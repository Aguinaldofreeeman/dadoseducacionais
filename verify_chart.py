import zipfile, re
z = zipfile.ZipFile(r'C:\Users\Aguinaldo\Downloads\estimativa_dou_2025.ods')
c = z.read('Chart_0/content.xml').decode('utf-8')
m = re.search(r'<chart:series[^>]*>', c)
print('SERIES:', m.group(0) if m else 'NONE')
attr = 'chart:data-label-number="percentage"'
print('has percentage label attr:', attr in c)
print('auto-position present:', 'chart:auto-position' in c)
