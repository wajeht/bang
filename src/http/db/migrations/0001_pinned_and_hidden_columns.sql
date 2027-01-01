-- Lists point out pinned and hidden rows with an icon, so these columns are gone.
UPDATE `users` SET `preferences` = json_set(
	`preferences`,
	'$.actions.columns', json((SELECT coalesce(nullif(json_group_array(value), '[]'), '["name"]') FROM json_each(`preferences`, '$.actions.columns') WHERE value <> 'hidden')),
	'$.bookmarks.columns', json((SELECT coalesce(nullif(json_group_array(value), '[]'), '["title"]') FROM json_each(`preferences`, '$.bookmarks.columns') WHERE value NOT IN ('pinned', 'hidden'))),
	'$.notes.columns', json((SELECT coalesce(nullif(json_group_array(value), '[]'), '["title"]') FROM json_each(`preferences`, '$.notes.columns') WHERE value NOT IN ('pinned', 'hidden')))
);
