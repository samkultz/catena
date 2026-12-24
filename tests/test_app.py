import unittest
import re
from pathlib import Path
from unittest.mock import patch

from app import app, load_module, parse_lines


class DocumentTests(unittest.TestCase):
    def test_metadata_and_skipped_indents(self):
        lines = parse_lines([
            'Capítulo\n',
            '{"ano": "1950", "reuniao": "SC", "tags": ["A"]}\n',
            '\t\tArtigo\\pTexto **importante**\n',
            '[]\n',
            '\tParágrafo\n',
            'Outro capítulo\n',
        ], {})
        self.assertEqual([line['has_children'] for line in lines], [True, False, False, False])
        self.assertEqual(lines[1]['collections'], ['SC', 'A'])
        self.assertEqual(lines[1]['year'], 1950)
        self.assertEqual(lines[1]['header_text'], 'Artigo')
        self.assertEqual(lines[2]['metadata'], {})
        self.assertEqual(lines[0]['header_text'], '')

    def test_module_filters_use_parsed_lines(self):
        document = {'lines': [
            {'collections': ['SC', 'A'], 'year': 1950},
            {'collections': ['SC'], 'year': 1950},
            {'collections': [], 'year': None},
        ]}
        with patch('app.load_document', return_value=(document, [{'collection': 'Comentários'}])):
            directory = Path(__file__).resolve().parents[1] / 'utils/base_files/digesto'
            documents, collections, years = load_module(directory)
        self.assertEqual(documents, [document])
        self.assertEqual(collections, ['SC', 'A', 'Comentários'])
        self.assertEqual(years['counts'], [{'year': 1950, 'count': 2}])

    def test_home_renders_corpus_and_search_script_without_duplicate_text_attributes(self):
        response = app.test_client().get('/')
        self.assertEqual(response.status_code, 200)
        self.assertIn(b'/static/search.js', response.data)
        self.assertNotIn(b'data-search-text=', response.data)
        self.assertIn(b'data-panel-id="polity:ci_ipb:', response.data)
        cells = re.findall(rb'class="(panel [^"]*)"', response.data)
        self.assertTrue(cells)
        self.assertTrue(all(b'panel-search-hidden' in cell.split() for cell in cells))


if __name__ == '__main__':
    unittest.main()
