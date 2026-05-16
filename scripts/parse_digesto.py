import re, json

digesto_txt_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
digesto_txt = open(digesto_txt_path, 'r').read()
digesto_json = json.loads(digesto_txt)

md_path = open('/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto.md', 'w')

for item in digesto_json:
    writing = True
    ementa = item['ementa']

    resolucao = item['resolucao']
    resolucao = re.sub(r'Resolve', r'\\nResolve', resolucao)
    resolucao = re.sub(r'RESOLVE', r'\\nResolve', resolucao)
    
    if len(ementa.split(': ', 1)) > 1:
        ementa_reuniaoInfo, ementa_docInfo = ementa.split(': ', 1)
        
        ementa_reuniao = ementa_reuniaoInfo.split('-')[0].strip()
        # às vezes é CE-E
        ementa_ano = ementa_reuniaoInfo.split(' -')[1].strip()
        ano = int(ementa_ano)
        
        ementa_docInfo = ementa_docInfo.split('-')
        ementa_docNum = ementa_docInfo[0].strip()
        ementa_docTitle = ementa_docInfo[1].strip()
        doc_info = {
            'reuniao': ementa_reuniao,
            'ano': ano,
            'docNum': ementa_docNum,
            'docTitle': ementa_docTitle
        }
        if writing: md_path.write(json.dumps(doc_info, ensure_ascii=False) + '\n')
        if writing: md_path.write(f'{ementa_reuniaoInfo} - {ementa_docNum}: **{ementa_docTitle}**\\n{resolucao}\n')
    # outro formato, uma linha
    else:
        if writing: md_path.write(f'**{ementa}**\\n{resolucao}\n')