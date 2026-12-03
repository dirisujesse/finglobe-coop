<script lang="ts">
	import { fullName } from '#lib/backoffice.ts';
	import MemberForm from '../../MemberForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Edit {fullName(data.member)} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/admin/members">Members</a> / <a href="/admin/members/{data.member.id}">{data.member.member_no}</a></div>
			<h1>Edit {fullName(data.member)}</h1>
		</div>
	</div>
	<MemberForm member={data.member as unknown as Record<string, string | number>} banks={data.banks} relationships={data.relationships} today={data.today} submitLabel="Save changes" message={form?.message} />
</div>
