from PIL import Image
import sys

def remove_background(image_path):
    print(f"Processing {image_path}...")
    try:
        img = Image.open(image_path).convert("RGBA")
        width, height = img.size
        pixels = img.load()

        # Helper to check if a pixel is "background-like" (white or greyish)
        # We start by sampling the corners.
        
        # Colors to remove. We'll identify them dynamically from the corners.
        bg_colors = set()
        
        # Check corners to find background colors
        corners = [(0, 0), (width-1, 0), (0, height-1), (width-1, height-1)]
        
        for x, y in corners:
            color = pixels[x, y]
            # If opaque, add to candidates
            if color[3] > 0:
                bg_colors.add(color)

        print(f"Identified background colors at corners: {bg_colors}")

        if not bg_colors:
            print("No opaque background found at corners. Skipping or already transparent?")
            return

        # Flood fill from edges
        # We'll use a stack-based flood fill
        stack = []
        for x in range(width):
            stack.append((x, 0))
            stack.append((x, height-1))
        for y in range(height):
            stack.append((0, y))
            stack.append((width-1, y))

        visited = set()
        
        # Fuzziness tolerance
        TOLERANCE = 10 

        def is_similar(c1, c2):
            return abs(c1[0] - c2[0]) < TOLERANCE and \
                   abs(c1[1] - c2[1]) < TOLERANCE and \
                   abs(c1[2] - c2[2]) < TOLERANCE

        count = 0
        while stack:
            x, y = stack.pop()
            
            if (x, y) in visited:
                continue
            if x < 0 or x >= width or y < 0 or y >= height:
                continue
            
            visited.add((x, y))
            
            current_color = pixels[x, y]
            
            # Check if this pixel matches one of our identified background colors
            is_bg = False
            for bg_c in bg_colors:
                if is_similar(current_color, bg_c):
                    is_bg = True
                    break
            
            # Additional check: typical checkerboard colors are explicitly white or light grey
            # White: (255, 255, 255)
            # Grey: (204, 204, 204) usually? Or varying.
            # Let's trust the flood fill similarity to the corner colors.
            
            if is_bg:
                # Make transparent
                pixels[x, y] = (0, 0, 0, 0)
                count += 1
                
                # Add neighbors
                stack.append((x+1, y))
                stack.append((x-1, y))
                stack.append((x, y+1))
                stack.append((x, y-1))

        print(f"removed {count} pixels.")
        img.save(image_path)
        print("Saved.")

    except Exception as e:
        print(f"Error processing {image_path}: {e}")

if __name__ == "__main__":
    for arg in sys.argv[1:]:
        remove_background(arg)
