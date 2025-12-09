from PIL import Image
import sys

def chroma_key_blue(image_path, output_path):
    print(f"Processing {image_path} -> {output_path}")
    try:
        img = Image.open(image_path).convert("RGBA")
        datas = img.getdata()

        newData = []
        
        # Target Blue Color (RGB 0, 0, 255)
        # Using a similar ratio logic: Blue is dominant and significantly brighter than Red and Green
        
        for item in datas:
            r, g, b, a = item
            
            # Simple Blue detection
            if b > 100 and b > r + 40 and b > g + 40:
                newData.append((0, 0, 0, 0)) # Fully Transparent
            else:
                newData.append(item)

        img.putdata(newData)
        img.save(output_path, "PNG")
        print("Saved.")

    except Exception as e:
        print(f"Error processing {image_path}: {e}")

if __name__ == "__main__":
    chroma_key_blue(sys.argv[1], sys.argv[2])
