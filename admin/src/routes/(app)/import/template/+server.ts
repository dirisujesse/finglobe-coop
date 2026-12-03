import { error } from '@sveltejs/kit';
import { requireRole } from '#lib/server/auth/guard.ts';
import { COLUMNS, templateCsv, type ImportKind } from '#lib/server/backoffice/importer.ts';
import type { RequestHandler } from './$types';

/** Empty CSV with the right header row, to fill in with a spreadsheet program. */
export const GET: RequestHandler = ({ locals, url }) => {
	requireRole(locals, 'admin');
	const kind = url.searchParams.get('kind') as ImportKind;
	if (!(kind in COLUMNS)) error(404, 'Unknown template.');
	return new Response('﻿' + templateCsv(kind), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="finglobe-${kind}-template.csv"`
		}
	});
};
