import zipfile, re
z = zipfile.ZipFile(r'C:\Users\Aguinaldo\Downloads\estimativa_dou_2025_copy.ods')
c = z.read('Chart_0/content.xml').decode('utf-8')
attr = 'chart:data-label-number="percentage"'
print('has percentage label attr:', attr in c)
m = re.search(r'<chart:series[^>]*>', c)
print('SERIES:', m.group(0) if m else 'NONE')
# also check diagram/chart properties for data caption
for kw in ['data-label', 'DataCaption', 'percentage']:
    print(kw, 'count:', c.count(kw))
