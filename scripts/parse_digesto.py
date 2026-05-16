import re, json

digesto_txt_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
digesto_txt = open(digesto_txt_path, 'r').read()
digesto_json = json.loads(digesto_txt)

md_path = open('/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto.md', 'w')

for item in digesto_json:
    ementa = item['ementa']
    # ementa_reuniao, ementa_docInfo = ementa.split(': ', 1)
    # ement
    
    
    resolucao = item['resolucao']
    resolucao = re.sub(r'Resolve', r'\\nResolve', resolucao)
    md_path.write(f'**{ementa}**\\n{resolucao}\n')