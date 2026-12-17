import { redirect } from '@sveltejs/kit';

/** The single paper form was replaced by one per category; old links go to the list of forms. */
export const GET = () => redirect(301, '/register/form');
