import pathlib,urllib.request
root=pathlib.Path(__file__).parent/'assets'
root.mkdir(exist_ok=True)
files={
'golos-regular.ttf':'https://fonts.gstatic.com/s/golostext/v7/q5uXsoe9Lv5t7Meb31EcOR9UdVTNs822plVRRQ5c.ttf',
'golos-semibold.ttf':'https://fonts.gstatic.com/s/golostext/v7/q5uXsoe9Lv5t7Meb31EcOR9UdVTNs822plWPQg5c.ttf',
'unbounded-medium.ttf':'https://fonts.gstatic.com/s/unbounded/v12/Yq6F-LOTXCb04q32xlpat-6uR42XTqtG6yrx040.ttf',
'Golos-OFL.txt':'https://raw.githubusercontent.com/google/fonts/main/ofl/golostext/OFL.txt',
'Unbounded-OFL.txt':'https://raw.githubusercontent.com/google/fonts/main/ofl/unbounded/OFL.txt'}
for name,url in files.items():
    data=urllib.request.urlopen(url,timeout=30).read()
    (root/name).write_bytes(data)
    print(name,len(data))
