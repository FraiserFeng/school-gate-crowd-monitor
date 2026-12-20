from PIL import Image
img = Image.new('RGB', (640, 480), color='white')
for y in range(200, 300):
    for x in range(220, 420):
        img.putpixel((x, y), (0, 0, 0))
img.save('test_roi.jpg', 'JPEG', quality=85)
print('test_roi.jpg saved')
