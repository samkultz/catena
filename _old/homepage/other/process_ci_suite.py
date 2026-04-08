from old.homepage.other.process_ci_suite import *
import re, roman

class Texto:
    def __init__(self):
        self.tipo = None
        self.conteudo = None
        self.numero = None
        self.capitulo = None
        self.secao = None
        self.artigo = None
        self.paragrafo = None
        self.alinea = None
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        # Imprime os atributos que possuem o atributo 'number'
        for attribute, value in self.__dict__.items():
            try:
                class_name = value.__class__.__name__
                print(f"{class_name} {value.number}, ", end='')
            except AttributeError:
                pass
        print()  # Pula uma linha ao final

class Capitulo:
    def __init__(self, line):
        m = re.match(r'CAPÍTULO (\w+): (.+)', line)
        if m:
            if m.group(1) == '0':
                self.chapNumber_roman = None
                self.number = m.group(1)
            else:
                self.chapNumber_roman = m.group(1)
                self.number = roman.fromRoman(self.chapNumber_roman)
            self.chapTitle = m.group(2)
        else:
            print(f'ERRO EM {line}')
            quit()
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        try:
            print(f"Capitulo {self.number}, ", end='')
        except AttributeError:
            pass

class Artigo:
    def __init__(self, line):
        m = re.match(r'Art\. (\w+)[\.:] (.+)', line)
        if m:
            num = m.group(1)
            self.number = re.sub('º', '', num)
            self.conteudo = m.group(2)
        else:
            print(f'ERRO EM {line}')
            quit()
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        try:
            print(f"Artigo {self.number}, ", end='')
        except AttributeError:
            print('error')
            pass

class Paragrafo:
    def __init__(self, line):
        m = re.match(r'§ (\w+)[\.:] (.+)', line)
        if m:
            num = m.group(1)
            self.number = re.sub('º', '', num)
            self.conteudo = m.group(2)
        else:
            print(f'ERRO EM {line}')
            quit()
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        try:
            print(f"Paragrafo {self.number}, ", end='')
        except AttributeError:
            pass

class Alinea:
    def __init__(self, line):
        m = re.match(r'(.)\) (.+)', line)
        if not m:
            m = re.match(r'(^[0-9]) - (.+)', line)
        if m:
            num = m.group(1)
            self.number = re.sub('º', '', num)
            self.conteudo = m.group(2)
        else:
            print(f'ERRO EM {line}')
            quit()
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        try:
            print(f"Alinea {self.number}, ", end='')
        except AttributeError:
            pass

class Secao:
    def __init__(self, line):
        m = re.match(r'SEÇÃO (.+) - (.+)', line)
        if m:
            num = m.group(1)[:-1]
            self.number = re.sub('º', '', num)
            self.conteudo = m.group(2)
        else:
            print(f'ERRO EM {line}')
            quit()
    def display(self):
        for attribute, value in self.__dict__.items():
            print(f"{attribute}: {value}")
    def spell(self):
        try:
            print(f"Secao {self.number}, ", end='')
        except AttributeError:
            pass
def inherit_context(texto, trail):
    mapping = {
        Capitulo: 'capitulo',
        Secao: 'secao',
        Artigo: 'artigo',
        Paragrafo: 'paragrafo',
        Alinea: 'alinea'
    }
    # Para cada tipo, percorre a pilha de trás para frente e, se o atributo correspondente
    # não estiver definido, atribui-o com o objeto encontrado.
    for cls, attr in mapping.items():
        if getattr(texto, attr, None) is None:
            for item in reversed(trail):
                if isinstance(item, cls):
                    setattr(texto, attr, item)
                    break

import re

def get_content(line, tipo):
    # Remove the 'º' character from the line if it exists
    line = line.replace('º', '')
    
    # Dictionary of regex patterns for each type
    patterns = {
        'capitulo': r'CAPÍTULO (\w+): (.+):',
        'secao': r'SEÇÃO (.+) - (.+)',
        'artigo': r'Art\. (\w+)[\.:] (.+)',
        'paragrafo': r'§ (\w+)[\.:] (.+)',
        'alinea': r'([a-zA-Z0-9]+)[\)\-] (.+)'
    }
    if tipo == 'alinea':
        # Try pattern for lettered alínea (e.g., "a) text")
        m = re.match(r'^[a-zA-Z]\) (.+)', line)
        if m:
            # Return the letter (first character of line) and the remaining text
            return line[0], m.group(1)
        # Otherwise try pattern for numbered alínea (e.g., "1 - text")
        m = re.match(r'^[0-9] - (.+)', line)
        if m:
            return line[0], m.group(1)
        return ""
    
    # Check if the tipo exists in the patterns dictionary
    elif tipo in patterns:
        m = re.match(patterns[tipo], line)
        if m:
            return m.group(1), m.group(2)
        return ""
    return ""

def process_code(path):
    # Processa o arquivo
    with open(path, 'r') as ci:
        ci_lines = ci.readlines()

    constituicao = []
    trail = []
    start = 0  # Adjust this according to the starting line

    for i, line in enumerate(ci_lines[start:], start=start):
        indent = line.count('\t')  # Count indentation (tabs)
        line = line.lstrip('\t')  # Remove leading tabs for cleaner processing
        trail = trail[:indent]  # Adjust the trail to match the current indentation level
        
        texto = Texto()  # Create a new Texto object for each line

        if line.startswith('CAPÍTULO'):
            texto.tipo = 'capitulo'
            capitulo = Capitulo(line)
            texto.capitulo = capitulo
            texto.numero, texto.conteudo = get_content(line, 'capitulo')
            trail.append(capitulo)
            
        elif line.startswith('SEÇÃO'):
            texto.tipo = 'secao'
            secao = Secao(line)
            texto.secao = secao
            texto.numero, texto.conteudo = get_content(line, 'secao')
            inherit_context(texto, trail)  # Apply context (inherit Capitulo if present)
            trail.append(secao)
            
        elif line.startswith('Art.'):
            texto.tipo = 'artigo'
            artigo = Artigo(line)
            texto.artigo = artigo
            texto.numero, texto.conteudo = get_content(line, 'artigo')
            inherit_context(texto, trail)  # Apply context (Capitulo and Artigo)
            trail.append(artigo)
            
        elif line.startswith('§'):
            texto.tipo = 'paragrafo'
            paragrafo = Paragrafo(line)
            texto.paragrafo = paragrafo
            texto.numero, texto.conteudo = get_content(line, 'paragrafo')
            inherit_context(texto, trail)  # Apply context (inherit Capitulo and Artigo)
            trail.append(paragrafo)
            
        elif re.match(r'^[a-zA-Z]\)', line) or re.match(r'^[0-9] - ', line):
            texto.tipo = 'alinea'
            alinea = Alinea(line)
            texto.alinea = alinea
            texto.numero, texto.conteudo = get_content(line, 'alinea')
            inherit_context(texto, trail)  # Apply context (inherit Capitulo, Artigo, Paragrafo)
            trail.append(alinea)
            
        else:
            print(f'ERROR AT LINE {i}: {line}')
            quit()
        
        # texto.spell()
        constituicao.append(texto)
    return constituicao

