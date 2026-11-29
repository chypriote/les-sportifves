UPDATE sections SET content = json_set(content, '$.buttons[0].join', json('true')) WHERE id IN ('strikingly-public-0', 'strikingly-public-4') AND json_extract(content, '$.buttons[0].url') = '#';
