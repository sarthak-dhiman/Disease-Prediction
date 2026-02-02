import os
import cv2
import torch
import numpy as np
from torch.utils.data import Dataset, DataLoader
from transformers import SegFormerForSemanticSegmentation, SegFormerFeatureExtractor
from torch import nn
from torch.optim import AdamW
from tqdm import tqdm
import albumentations as A
import albumentations.augmentations.geometric.transforms as transforms

# Config
DATA_DIR = r"D:\Disease Prediction\Dataset\combined_sclera"
MODEL_NAME = "nvidia/segformer-b0-finetuned-ade-512-512"
SAVE_PATH = "sclera_segformer.pth"
BATCH_SIZE = 4
EPOCHS = 20
LR = 6e-5
IMG_SIZE = (512, 512)

class ScleraDataset(Dataset):
    def __init__(self, root_dir, feature_extractor, train=True):
        self.root_dir = root_dir
        self.feature_extractor = feature_extractor
        self.train = train
        
        self.img_dir = os.path.join(root_dir, "JPEGImages")
        self.mask_dir = os.path.join(root_dir, "SegmentationClass")
        
        self.images = [f for f in os.listdir(self.img_dir) if f.endswith(('.jpg', '.png'))]
        
        # Augmentations (more aggressive for training)
        if self.train:
            self.transform = A.Compose([
                A.Resize(IMG_SIZE[0], IMG_SIZE[1]),
                A.HorizontalFlip(p=0.5),
                A.RandomBrightnessContrast(p=0.2),
                A.Rotate(limit=20, p=0.5),
                A.GaussNoise(p=0.2),
                # A.ElasticTransform(p=0.2) # Optional, can be heavy
            ])
        else:
            self.transform = A.Compose([
                A.Resize(IMG_SIZE[0], IMG_SIZE[1])
            ])

    def __len__(self):
        return len(self.images)

    def __getitem__(self, idx):
        img_name = self.images[idx]
        img_path = os.path.join(self.img_dir, img_name)
        
        # Mask name: try same stem with .png
        stem = os.path.splitext(img_name)[0]
        mask_path = os.path.join(self.mask_dir, stem + ".png")
        
        image = cv2.imread(img_path)
        image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        
        if os.path.exists(mask_path):
            mask = cv2.imread(mask_path, cv2.IMREAD_UNCHANGED) # Load RGB/BGR mask
            # Convert to binary {0, 1}
            # Any non-black pixel is sclera
            if len(mask.shape) == 3:
                mask = np.max(mask, axis=2) # Flatten channels
            mask = (mask > 0).astype(np.float32)
        else:
            # Fallback (shouldn't happen with our valid_pairs verification)
            mask = np.zeros((image.shape[0], image.shape[1]), dtype=np.float32)
            
        transformed = self.transform(image=image, mask=mask)
        image = transformed["image"]
        mask = transformed["mask"]
        
        # SegFormer Preprocessing
        # Do NOT assume standardized output, handle manually if needed, 
        # but feature_extractor handles normalization.
        encoded_inputs = self.feature_extractor(image, return_tensors="pt")
        
        pixel_values = encoded_inputs.pixel_values.squeeze()
        
        # SegFormer expects labels as LongTensor? No, CrossEntropy usually
        # But Resize usually creates Float mask. Need to preserve integer class for CE.
        # However, we are doing binary segmentation. Check dimensionality.
        # SegFormer output: (batch, num_classes, H/4, W/4). 
        # We need to resize mask to H/4, W/4? Or upsample logits?
        
        # Standard approach: Upsample logits (in training loop) OR default (if configured)
        # We will keep mask full size and let the loop handle comparison (upsampling output)
        
        return pixel_values, torch.tensor(mask, dtype=torch.long)

def train():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")
    
    feature_extractor = SegFormerFeatureExtractor.from_pretrained(MODEL_NAME)
    # Reduce size for memory safety
    feature_extractor.size = IMG_SIZE 
    
    dataset = ScleraDataset(DATA_DIR, feature_extractor, train=True)
    dataloader = DataLoader(dataset, batch_size=BATCH_SIZE, shuffle=True)
    
    # Model: 2 classes (Background, Sclera)
    model = SegFormerForSemanticSegmentation.from_pretrained(
        MODEL_NAME, 
        num_labels=2,
        ignore_mismatched_sizes=True
    )
    model.to(device)
    
    optimizer = AdamW(model.parameters(), lr=LR)
    
    print("Starting Training...")
    
    for epoch in range(EPOCHS):
        model.train()
        total_loss = 0
        
        loop = tqdm(dataloader, desc=f"Epoch {epoch+1}/{EPOCHS}")
        for pixel_values, masks in loop:
            pixel_values = pixel_values.to(device)
            masks = masks.to(device)
            
            optimizer.zero_grad()
            
            outputs = model(pixel_values=pixel_values, labels=masks)
            
            # SegFormer usually returns loss automatically if labels provided
            # Note: SegFormer downsamples masks internally? Or upsamples logits?
            # With `labels` passed, it calculates loss.
            # But we must ensure mask size matches what the model expects (H/4, W/4) OR 
            # allow model to interpolate. 
            # transformers implementation usually upsamples logits to `labels` size in loss calculation.
            
            loss = outputs.loss
            total_loss += loss.item()
            
            loss.backward()
            optimizer.step()
            
            loop.set_postfix(loss=loss.item())
            
        avg_loss = total_loss / len(dataloader)
        print(f"Epoch {epoch+1} Loss: {avg_loss:.4f}")
        
    torch.save(model.state_dict(), SAVE_PATH)
    print(f"Model saved to {SAVE_PATH}")

if __name__ == "__main__":
    train()
