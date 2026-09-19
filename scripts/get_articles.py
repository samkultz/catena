import re, json
from digesto_decode import digesto_decode

path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_response.txt'
arts_path = '/Users/samkultz/Library/Mobile Documents/com~apple~CloudDocs/PycharmProjects/catena/utils/base_files/digesto/digesto_articles.json'

with open(path, 'r') as f:
    data = json.load(f)
arts_file = open(arts_path, 'w')

articles = []
for item in data:
    if 'art.' not in str(item).lower():
        continue
    to_save = item
    
    cited_articles = re.findall(r'art\.\s*\d+', str(item), re.IGNORECASE)
    to_save['cited_articles'] = cited_articles
    articles.append(to_save)
json.dump(articles, arts_file, indent=4, ensure_ascii=False)