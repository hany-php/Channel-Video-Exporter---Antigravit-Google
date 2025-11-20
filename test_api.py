import urllib.request
import json
import ssl

# Create an SSL context that ignores certificate verification errors (for local testing if needed)
ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

api_key = "AIzaSyAV0MH74cSE8_gTEsfLsM4ZD18IZzQCGpA"
url = f"https://www.googleapis.com/youtube/v3/channels?part=snippet&id=UC_x5XG1OV2P6uZZ5FSM9Ttw&key={api_key}"

try:
    with urllib.request.urlopen(url, context=ctx) as response:
        print(f"Status Code: {response.getcode()}")
        data = json.loads(response.read().decode())
        print(json.dumps(data, indent=2))
except urllib.error.HTTPError as e:
    print(f"HTTP Error: {e.code}")
    error_body = e.read().decode()
    print("Error Body:")
    print(error_body)
except Exception as e:
    print(f"Error: {e}")
