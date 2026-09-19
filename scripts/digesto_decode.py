import json
from utils.decode_string import decode_string
def digesto_decode(path=None, out_path=None):
    if path is None:
        path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
    if out_path is None:
        # out_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response_decoded.txt'
        out_path = path

    with open(path, 'r') as f:
        data = json.load(f)

    for item in data:
        ementa = item['ementa']
        ementa_decoded = decode_string(ementa)
        resolucao = item['resolucao']
        resolucao_decoded = decode_string(resolucao)

    #save decoded data
    with open(out_path, 'w') as f:
        json.dump(data, f, ensure_ascii=False, indent=4)