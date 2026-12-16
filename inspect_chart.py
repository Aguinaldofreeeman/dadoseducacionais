import zipfile, re

path = r'C:\Users\Aguinaldo\Downloads\estimativa_dou_2025.ods'
z = zipfile.ZipFile(path)
c = z.read('Chart_0/content.xml').decode('utf-8')

i = c.find('<chart:series')
print('SERIES TAG:')
print(c[i:i+400])
print()

m = re.search(r'<style:style style:name="ch8".*?</style:style>', c, re.S)
print('CH8 STYLE:')
print(m.group(0) if m else 'not found')
print()

# Show all chart:data-label occurrences
print('data-label occurrences:', c.count('data-label'))
