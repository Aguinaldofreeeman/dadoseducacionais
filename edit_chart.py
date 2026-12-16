import zipfile, shutil, os, re

path = r'C:\Users\Aguinaldo\Downloads\estimativa_dou_2025.ods'
tmp = path + '.tmp'

z = zipfile.ZipFile(path, 'r')
names = z.namelist()
data = {n: z.read(n) for n in names}
z.close()

c = data['Chart_0/content.xml'].decode('utf-8')

series_old = ('<chart:series chart:style-name="ch8" '
              'chart:values-cell-range-address="BRASIL_E_UFs.F2:BRASIL_E_UFs.F6" '
              'chart:label-cell-address="BRASIL_E_UFs.F1:BRASIL_E_UFs.F1" '
              'chart:class="chart:circle">')
series_new = series_old.replace('chart:class="chart:circle">',
                                'chart:class="chart:circle" chart:data-label-number="percentage">')

changed = False
if series_old in c and 'chart:data-label-number="percentage"' not in c:
    c = c.replace(series_old, series_new)
    changed = True
elif 'chart:data-label-number="percentage"' in c:
    print('Labels already present; no change needed.')
else:
    raise SystemExit('series tag not found: ' + series_old)

# add auto-position to ch8 chart-properties if missing
m2 = re.search(r'<style:style style:name="ch8".*?</style:style>', c, re.S)
if m2:
    sty = m2.group(0)
    if 'chart:auto-position' not in sty:
        sty2 = sty.replace('<style:chart-properties chart:link-data-style-to-source="true"/>',
                           '<style:chart-properties chart:link-data-style-to-source="true" chart:auto-position="true"/>')
        c = c.replace(sty, sty2)
        changed = True

if changed:
    data['Chart_0/content.xml'] = c.encode('utf-8')
    with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as out:
        for n in names:
            out.writestr(n, data[n])
    shutil.move(tmp, path)
    print('Edited and saved.')
else:
    print('Nothing changed.')
