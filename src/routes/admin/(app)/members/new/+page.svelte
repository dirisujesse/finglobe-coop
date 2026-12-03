<script lang="ts">
	import MemberForm from '../MemberForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Add member | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><div class="crumbs"><a href="/admin/members">Members</a></div><h1>Add member</h1><p class="muted small">For members who joined offline. Online applicants are added by approving their application.</p></div>
	</div>
	<MemberForm banks={data.banks} relationships={data.relationships} today={data.today} submitLabel="Create member" message={form?.message} />
</div>
