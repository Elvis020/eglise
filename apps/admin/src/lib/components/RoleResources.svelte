<script lang="ts">
  import { untrack } from 'svelte';
  import IconUpload from '@tabler/icons-svelte-runes/icons/upload';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import {
    getDemoResource,
    listDemoResources,
    saveDemoResource,
    uploadRoleResource,
    type ResourceUploadProgress,
    type ResourceAudience,
    type RoleResource
  } from '$lib/role-resources';
  import { maxResourceSize, maxResourceSizeLabel } from '$lib/resource-contract';
  import type { V2Role } from '$lib/v2-roles';

  let { role, prototype, canUpload }: { role: V2Role; prototype: boolean; canUpload: boolean } =
    $props();

  const options = [
    { value: 'facilitator', label: 'Facilitator' },
    { value: 'school_facilitator', label: 'School facilitator' }
  ];

  let selectedAudience = $state('facilitator');
  let file = $state<File | null>(null);
  let input = $state<HTMLInputElement>();
  let items = $state<RoleResource[]>([]);
  let loading = $state(true);
  let saving = $state(false);
  let uploadProgress = $state<ResourceUploadProgress | null>(null);
  let listError = $state('');
  let actionError = $state('');
  let success = $state('');
  let dragging = $state(false);
  let dragDepth = 0;
  let generation = 0;
  const audience = $derived<ResourceAudience>(
    role === 'facilitator' || role === 'school_facilitator'
      ? role
      : (selectedAudience as ResourceAudience)
  );

  function url(audience: ResourceAudience, id?: string): string {
    const params = new URLSearchParams({ audience });

    if (id) params.set('id', id);

    return `/api/role-resources${id ? '/file' : ''}?${params}`;
  }

  async function load(target: ResourceAudience): Promise<RoleResource[]> {
    if (prototype) return listDemoResources(target);

    const response = await fetch(url(target));

    if (!response.ok) throw new Error('Unable to load resources. Please try again.');

    return (await response.json()).items;
  }

  function sortItems(result: RoleResource[]): RoleResource[] {
    return [...result].sort((left, right) => left.name.localeCompare(right.name));
  }

  async function refresh(target: ResourceAudience, request: number): Promise<void> {
    loading = true;
    listError = '';

    try {
      const result = await load(target);

      if (request === generation) items = sortItems(result);
    } catch {
      if (request === generation) listError = 'Unable to load resources. Please try again.';
    } finally {
      if (request === generation) loading = false;
    }
  }

  $effect(() => {
    const target = audience;
    const request = ++generation;

    items = [];
    actionError = '';
    success = '';
    file = null;
    dragging = false;
    dragDepth = 0;
    untrack(() => {
      if (input) input.value = '';
    });
    void refresh(target, request);

    return () => {
      generation++;
    };
  });

  function selectFiles(files: FileList | null): void {
    actionError = '';
    success = '';

    if (!files || files.length === 0) return;

    if (files.length !== 1 || files[0].size === 0 || files[0].size > maxResourceSize) {
      actionError =
        files.length !== 1
          ? 'Choose one file at a time.'
          : `File must be nonempty and ${maxResourceSizeLabel} or smaller.`;
      file = null;
      if (input) input.value = '';

      return;
    }

    file = files[0];
    if (input) input.files = files;
  }

  function removeFile(): void {
    file = null;
    actionError = '';
    success = '';
    if (input) {
      input.value = '';
      input.focus();
    }
  }

  function isFileDrag(event: DragEvent): boolean {
    return Array.from(event.dataTransfer?.types ?? []).includes('Files');
  }

  function dragEnter(event: DragEvent): void {
    event.preventDefault();
    if (!isFileDrag(event) || saving) return;
    dragDepth++;
    dragging = true;
  }

  function dragOver(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer)
      event.dataTransfer.dropEffect = isFileDrag(event) && !saving ? 'copy' : 'none';
  }

  function dragLeave(event: DragEvent): void {
    event.preventDefault();
    if (!isFileDrag(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    dragging = dragDepth > 0;
  }

  function drop(event: DragEvent): void {
    event.preventDefault();
    dragDepth = 0;
    dragging = false;
    if (isFileDrag(event) && !saving) selectFiles(event.dataTransfer?.files ?? null);
  }

  function fileSize(size: number): string {
    if (size < 1024) return `${size} B`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KiB`;

    return `${(size / (1024 * 1024)).toFixed(1)} MiB`;
  }

  async function upload(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!file || !canUpload || saving || loading || listError) return;
    if (file.size === 0 || file.size > maxResourceSize) {
      actionError = `File must be nonempty and ${maxResourceSizeLabel} or smaller.`;

      return;
    }

    const target = audience;
    const request = generation;

    saving = true;
    uploadProgress = prototype
      ? { phase: 'saving' }
      : { phase: 'uploading', loaded: 0, total: null };
    actionError = '';
    success = '';

    try {
      let item: RoleResource;

      if (prototype) {
        item = await saveDemoResource(target, file);
      } else {
        item = await uploadRoleResource(target, file, (progress) => {
          uploadProgress = progress;
        });
      }
      if (request !== generation) return;
      items = sortItems([...items, item]);
      file = null;
      if (input) input.value = '';
      success = 'Resource uploaded.';
    } catch (error) {
      if (request === generation)
        actionError = error instanceof Error ? error.message : 'Unable to upload resource.';
    } finally {
      saving = false;
      uploadProgress = null;
    }
  }

  async function download(item: RoleResource): Promise<void> {
    actionError = '';
    const request = generation;

    try {
      const blob = await getDemoResource(item.audience, item.id);

      if (request !== generation) return;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = objectUrl;
      link.download = item.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch {
      if (request === generation)
        actionError = 'Unable to download the resource. Please try again.';
    }
  }
</script>

<section aria-labelledby="materials-heading" class="materials">
  <div>
    <h2 id="materials-heading">Facilitator materials</h2>
    <p class="hint">
      {canUpload
        ? 'Share a file with one facilitator group.'
        : role === 'owner' || role === 'admin'
          ? 'Download materials shared with facilitator groups.'
          : 'Download materials shared with your group.'}
    </p>
  </div>
  {#if role === 'owner' || role === 'admin'}
    <div class="audience-field">
      <label for="resource-audience">Facilitator group</label>
      <EgliseSelect
        id="resource-audience"
        bind:value={selectedAudience}
        {options}
        disabled={saving}
      />
    </div>
  {/if}
  {#if canUpload}
    <form class="upload-form" onsubmit={upload}>
      <div class="file-field">
        <div
          class="file-picker-shell"
          role="group"
          aria-label="File selection"
          class:dragging
          ondragenter={dragEnter}
          ondragover={dragOver}
          ondragleave={dragLeave}
          ondrop={drop}
        >
          <label class:disabled={saving} class="file-picker">
            <input
              id="resource-file"
              type="file"
              aria-label="Choose a file"
              aria-describedby="resource-file-description resource-file-selection"
              bind:this={input}
              onchange={(event) => selectFiles(event.currentTarget.files)}
              disabled={saving}
            />
            <IconUpload size={24} stroke={1.5} aria-hidden="true" />
            <span class="file-copy">
              {#if file}
                <span class="file-name" title={file.name}>{file.name}</span>
                <span class="file-meta">{fileSize(file.size)}</span>
              {:else}
                <span>Drop a file or <span class="browse">browse</span></span>
              {/if}
            </span>
            {#if file}<span class="browse change">Change</span>{/if}
          </label>
          {#if file}
            <button class="remove" type="button" onclick={removeFile} disabled={saving}
              >Remove</button
            >
          {/if}
        </div>
        <span id="resource-file-selection" class="sr-only" role="status" aria-live="polite">
          {file ? `Selected: ${file.name}, ${fileSize(file.size)}.` : 'No file selected.'}
        </span>
      </div>
      <button
        class="button primary"
        type="submit"
        disabled={!file || saving || loading || Boolean(listError)}>Upload file</button
      >
      <p id="resource-file-description" class="upload-hint">
        One file per upload, up to {maxResourceSizeLabel}. Compress larger files first.
      </p>
      {#if saving && uploadProgress}
        <div class="upload-progress-row">
          <div class="upload-progress">
            <span class="sr-only" role="status" aria-live="polite">
              {uploadProgress.phase === 'saving' ? 'Saving resource.' : 'Uploading resource.'}
            </span>
            {#if uploadProgress.phase === 'saving'}
              <span aria-hidden="true">Saving…</span>
              <progress aria-label="Saving resource"></progress>
            {:else if uploadProgress.total !== null}
              <span aria-hidden="true"
                >Uploading… {Math.min(
                  100,
                  Math.floor((uploadProgress.loaded / uploadProgress.total) * 100)
                )}%</span
              >
              <progress
                aria-label="Uploading resource"
                value={uploadProgress.loaded}
                max={uploadProgress.total}
              ></progress>
            {:else}
              <span aria-hidden="true">Uploading…</span>
              <progress aria-label="Uploading resource"></progress>
            {/if}
          </div>
        </div>
      {/if}
    </form>
  {/if}
  {#if actionError}<p class="error" role="alert">{actionError}</p>{/if}
  {#if success}<p class="hint" role="status">{success}</p>{/if}
  {#if loading}
    <div class="resource-list loading-list" role="status" aria-label="Loading resources">
      {#each [1, 2, 3] as row (row)}<div class="resource-row">
          <span class="loading-bone"></span>
        </div>{/each}
    </div>
  {:else if listError}
    <p class="error" role="alert">
      {listError}
      <button type="button" onclick={() => refresh(audience, ++generation)}>Retry</button>
    </p>
  {:else if items.length === 0}
    <p class="empty">No materials have been shared with this group yet.</p>
  {:else}
    <div class="resource-list">
      {#each items as item (item.id)}
        <div class="resource-row">
          <span>{item.name}</span>
          {#if prototype}
            <button
              type="button"
              onclick={() => download(item)}
              aria-label={`Download ${item.name}`}>Download</button
            >
          {:else}
            <a
              data-sveltekit-reload
              href={url(item.audience, item.id)}
              aria-label={`Download ${item.name}`}>Download</a
            >
          {/if}
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .materials {
    display: grid;
    gap: 16px;
  }
  h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }
  .hint {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .audience-field :global(label) {
    display: block;
    margin-bottom: 8px;
    font-weight: 600;
  }
  .audience-field {
    max-width: 360px;
  }
  .upload-form {
    display: flex;
    align-items: center;
    gap: 8px 16px;
    flex-wrap: wrap;
  }
  .upload-hint {
    flex-basis: 100%;
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-sm);
  }
  .file-field {
    min-width: 260px;
    width: min(100%, 420px);
  }
  .file-picker-shell {
    display: flex;
    align-items: center;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
  }
  .file-picker {
    flex: 1;
    min-width: 0;
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 72px;
    padding: 12px 16px;
    border-radius: 8px;
    cursor: pointer;
  }
  .file-picker-shell:has(.file-picker:hover),
  .file-picker-shell.dragging {
    border-color: var(--primary);
    background: var(--surface);
  }
  .file-picker:has(input:focus-visible) .browse {
    outline: 2px solid var(--primary);
    outline-offset: 3px;
    border-radius: 2px;
  }
  .remove {
    margin-right: 16px;
    padding: 4px;
    border: 0;
    background: none;
    color: var(--text-secondary);
    font: inherit;
    font-size: 14px;
    text-decoration: underline;
    cursor: pointer;
  }
  .remove:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
  }
  .remove:disabled {
    cursor: default;
    opacity: 0.65;
  }
  .upload-progress-row {
    flex-basis: 100%;
  }
  .upload-progress {
    display: grid;
    gap: 4px;
    width: min(100%, 420px);
    color: var(--text-secondary);
    font-size: 12px;
  }
  .upload-progress progress {
    width: 100%;
    height: 6px;
    accent-color: var(--primary);
  }
  .file-picker.disabled {
    opacity: 0.65;
    cursor: default;
  }
  .file-picker input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .file-picker :global(svg) {
    flex: 0 0 24px;
    width: 24px;
    height: 24px;
    color: var(--text-secondary);
  }
  .file-copy {
    display: grid;
    gap: 4px;
    min-width: 0;
    font-size: 14px;
  }
  .file-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .file-meta {
    color: var(--text-secondary);
    font-size: 12px;
  }
  .browse {
    color: var(--primary);
    font-weight: 600;
    text-decoration: underline;
  }
  .change {
    margin-left: auto;
    font-size: 14px;
  }
  .resource-list,
  .empty {
    margin: 0;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .empty {
    padding: 16px 18px;
    color: var(--text-secondary);
  }
  .resource-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 16px 18px;
    overflow-wrap: anywhere;
  }
  .resource-row + .resource-row {
    border-top: 1px solid var(--border);
  }
  .resource-row a,
  .resource-row button,
  .error button {
    color: var(--primary);
    text-decoration: underline;
    background: none;
    border: 0;
    cursor: pointer;
    font: inherit;
  }
  .loading-bone {
    display: block;
    width: 45%;
    height: 16px;
    border-radius: 6px;
    background: var(--surface);
  }
  .error {
    margin: 0;
    color: var(--danger);
  }
</style>
