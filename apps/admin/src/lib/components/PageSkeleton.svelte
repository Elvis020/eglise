<script lang="ts">
  type SkeletonSection =
    'attendance-picker' | 'feedback-list' | 'feedback-thread' | 'welfare-form' | 'study-list';

  let {
    routeId,
    section,
    navigation = false,
    showRoleColumn = false
  }: {
    routeId: string;
    section?: SkeletonSection;
    navigation?: boolean;
    showRoleColumn?: boolean;
  } = $props();

  function slots(count: number): number[] {
    return Array.from({ length: count }, (_, index) => index);
  }

  const route = $derived(routeId.toLowerCase());
  const isFeedback = $derived(section?.startsWith('feedback') || route.includes('feedback'));
  const isFeedbackThread = $derived(section === 'feedback-thread');
  const isWelfare = $derived(section === 'welfare-form' || route.includes('welfare'));
  const isAttendance = $derived(route.includes('attendance'));
  const isStudyDetail = $derived(route.includes('bible-study/classes/'));
  const isStudy = $derived(
    (section === 'study-list' || route.includes('bible-study')) && !isStudyDetail
  );
  const isWorkspace = $derived(route.includes('workspace'));
  const isSettings = $derived(route.includes('settings'));
  const isResources = $derived(route.includes('resources') || route.includes('announcements'));
  const isPersonDetail = $derived(route.includes('/people/') && !route.includes('/people/add'));
  const isReportDetail = $derived(route.includes('/reports/'));
  const isReportsRegister = $derived(route === '/reports');
  const isAttendanceDetail = $derived(route.includes('/attendance/'));
  const isPeopleRegister = $derived(route === '/people');
  const isForm = $derived(
    section === 'welfare-form' ||
      route.includes('add') ||
      route.includes('edit') ||
      route.includes('new') ||
      route.includes('membership')
  );
  const loadingLabel = $derived(
    section === 'attendance-picker'
      ? 'Loading people'
      : isFeedbackThread
        ? 'Loading feedback conversation'
        : isFeedback
          ? 'Loading feedback inbox'
          : isForm
            ? 'Loading form'
            : isStudy
              ? 'Loading Bible Study'
              : isWorkspace
                ? 'Loading workspace'
                : isSettings
                  ? 'Loading settings'
                  : isResources
                    ? 'Loading content'
                    : isPersonDetail || isReportDetail || isAttendanceDetail || isStudyDetail
                      ? 'Loading record'
                      : 'Loading page'
  );
</script>

{#snippet pageHead(actions = true)}
  <div class="page-head-skeleton">
    <div class="heading-bones">
      <span class="bone eyebrow"></span><span class="bone title"></span><span class="bone intro"
      ></span>
    </div>
    {#if actions}<span class="bone button"></span>{/if}
  </div>
{/snippet}

{#snippet feedbackTableSkeleton(rows = 10)}
  <table aria-hidden="true" class:admin-view={showRoleColumn} class="feedback-inbox-skeleton">
    <colgroup>
      <col class="feedback-sk-col-subject" />
      <col class="feedback-sk-col-area" />
      {#if showRoleColumn}
        <col class="feedback-sk-col-role" />
      {/if}
      <col class="feedback-sk-col-from" />
      <col class="feedback-sk-col-updated" />
      <col class="feedback-sk-col-status" />
    </colgroup>
    <thead>
      <tr>
        <th scope="col"><span class="bone feedback-sk-th short"></span></th>
        <th scope="col"><span class="bone feedback-sk-th tiny"></span></th>
        {#if showRoleColumn}
          <th scope="col"><span class="bone feedback-sk-th tiny"></span></th>
        {/if}
        <th scope="col"><span class="bone feedback-sk-th tiny"></span></th>
        <th scope="col"><span class="bone feedback-sk-th tiny"></span></th>
        <th class="feedback-sk-status-head" scope="col"
          ><span class="bone feedback-sk-th tiny"></span></th
        >
      </tr>
    </thead>
    <tbody>
      {#each slots(rows) as index (index)}
        <tr>
          <td>
            <div class="feedback-sk-subject-cell">
              <span class="bone feedback-sk-index"></span>
              <span
                class="bone feedback-sk-subject"
                style={`width: ${index % 3 === 0 ? '68%' : index % 3 === 1 ? '54%' : '76%'}`}
              ></span>
            </div>
          </td>
          <td><span class="bone feedback-sk-tag"></span></td>
          {#if showRoleColumn}
            <td><span class="bone feedback-sk-role"></span></td>
          {/if}
          <td><span class="bone feedback-sk-author"></span></td>
          <td><span class="bone feedback-sk-date"></span></td>
          <td class="feedback-sk-status-cell"><span class="bone feedback-sk-status"></span></td>
        </tr>
      {/each}
    </tbody>
  </table>
{/snippet}

{#snippet registerRows(rows = 5, avatar = true)}
  <div class="register-skeleton">
    {#each slots(rows) as index (index)}
      <div class:no-avatar={!avatar} class="register-row">
        {#if avatar}<span class="bone avatar"></span>{/if}
        <span class="bone row-title"></span><span class="bone row-copy"></span><span
          class="bone row-copy desktop-only"
        ></span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet stats(compact = false)}
  <div class:compact-stats={compact} class="stats-skeleton">
    {#each slots(3) as index (index)}
      <div class="stat-bone">
        <span class="bone short"></span><span class="bone stat-value"></span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet calendar()}
  <div class="period-bones">
    <span class="bone control"></span><span class="bone control"></span>
    <div class="period-steps">
      <span class="bone button secondary"></span><span class="bone button secondary"></span>
    </div>
  </div>
{/snippet}

<svelte:element
  this={section ? 'section' : 'div'}
  aria-busy="true"
  class:page={!section}
  class:route-skeleton={!section}
  class:route-skeleton-navigation={!section && navigation}
  class:section-skeleton={Boolean(section)}
  data-skeleton={routeId}
  role="status"
>
  <span class="sr-only">{loadingLabel}</span>

  {#if section === 'attendance-picker'}
    <div class="attendance-picker-skeleton">
      <span class="bone control search"></span>
      <div class="alphabet-bones">
        <span class="bone marker"></span><span class="bone short"></span>
      </div>
      {#each slots(5) as index (index)}<div class="person-row">
          <span class="bone avatar"></span><span class="bone row-title"></span><span
            class="bone check"
          ></span>
        </div>{/each}
    </div>
  {:else if isFeedback}
    {#if isFeedbackThread}
      <div class="thread-skeleton">
        {#each slots(3) as index (index)}<div class:outgoing={index === 1} class="message">
            <span class="bone short"></span><span class="bone"></span><span class="bone medium"
            ></span>
          </div>{/each}
        <div class="reply-bones">
          <span class="bone textarea"></span><span class="bone button"></span>
        </div>
      </div>
    {:else if !section}
      {@render pageHead()}
      <div class="toolbar-bones">
        <span class="bone control"></span><span class="bone control compact"></span>
      </div>
      <div class="feedback-sk-card">
        {@render feedbackTableSkeleton(8)}
      </div>
    {:else}
      {@render feedbackTableSkeleton(10)}
    {/if}
  {:else if section === 'welfare-form'}
    <div class="welfare-picker-bones">
      <span class="bone label"></span><span class="bone control"></span><span class="bone row-copy"
      ></span>
    </div>
  {:else if isForm}
    <div class="form-head">
      <span class="bone breadcrumb"></span><span class="bone title"></span><span class="bone intro"
      ></span>
    </div>
    <div class="form-skeleton">
      {#each slots(5) as index (index)}<div class:full-width={index > 2} class="field-bones">
          <span class="bone label"></span><span class:textarea={index === 4} class="bone control"
          ></span>
        </div>{/each}
      <div class="form-actions">
        <span class="bone button secondary"></span><span class="bone button"></span>
      </div>
    </div>
  {:else if isStudy}
    {#if section === 'study-list'}
      {@render registerRows(3, false)}
    {:else}
      {@render pageHead()}
      {#each slots(2) as index (index)}<div class="content-group">
          <span class="bone eyebrow"></span><span class="bone section-title"
          ></span>{@render registerRows(3, false)}
        </div>{/each}
    {/if}
  {:else if isWorkspace}
    {@render pageHead(false)}
    {#each slots(3) as index (index)}<div class="workspace-group">
        <span class="bone eyebrow"></span>{#each slots(3) as index (index)}<div
            class="workspace-item"
          >
            <span class="bone icon"></span><span class="bone row-title"></span><span
              class="bone row-copy"
            ></span>
          </div>{/each}
      </div>{/each}
  {:else if isSettings || isResources}
    {@render pageHead(isResources)}
    {#each slots(3) as index (index)}<div class="content-group settings-group">
        <span class="bone eyebrow"></span><span class="bone section-title"></span><span
          class="bone intro"
        ></span><span class="bone"></span><span class="bone medium"></span>
      </div>{/each}
  {:else if isReportDetail}
    <span class="bone breadcrumb"></span>
    {@render pageHead()}
    {@render stats()}
    {@render registerRows(4, false)}
  {:else if isPersonDetail || isAttendanceDetail || isStudyDetail}
    <div class="form-head">
      <span class="bone breadcrumb"></span><span class="bone title"></span><span class="bone intro"
      ></span>
    </div>
    <div class="detail-summary">
      <span class="bone avatar profile"></span><span class="bone section-title"></span><span
        class="bone medium"
      ></span>
    </div>
    <div class="detail-grid">
      <div class="detail-panel">
        <span class="bone section-title"></span><span class="bone"></span><span class="bone"></span>
      </div>
      <div class="detail-panel">
        <span class="bone section-title"></span><span class="bone"></span><span class="bone medium"
        ></span>
      </div>
    </div>
  {:else}
    {@render pageHead()}
    {#if isPeopleRegister}{@render stats()}{/if}
    {#if isReportsRegister || isAttendance}
      {@render calendar()}
      {@render stats(isReportsRegister)}
      <span class="bone section-title register-heading"></span>
    {:else if isWelfare}<div class="category-bones">
        <span class="bone tab"></span><span class="bone tab"></span><span class="bone tab"></span>
      </div>{/if}
    {#if !isReportsRegister && !isAttendance}
      <div class="toolbar-bones">
        <span class="bone control search"></span><span class="bone control"></span>
      </div>
    {/if}
    {@render registerRows(5, isPeopleRegister)}
  {/if}
</svelte:element>

<style>
  .section-skeleton,
  .route-skeleton {
    box-sizing: border-box;
    min-width: 0;
    overflow: clip;
    pointer-events: none;
    width: min(100%, 1120px);
  }
  .route-skeleton {
    mask-image: linear-gradient(black calc(100% - 16px), transparent);
  }
  .route-skeleton-navigation {
    animation: skeleton-enter 140ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  @keyframes skeleton-enter {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .bone {
    background: var(--surface, #eee8da);
    border-radius: 6px;
    display: block;
    height: 14px;
    width: 100%;
  }
  .eyebrow {
    height: 10px;
    width: 92px;
  }
  .title {
    height: 35px;
    margin-top: 14px;
    max-width: 440px;
    width: 78%;
  }
  .intro {
    margin-top: 12px;
    max-width: 580px;
    width: 88%;
  }
  .section-title {
    height: 24px;
    max-width: 300px;
    width: 52%;
  }
  .short {
    width: 34%;
  }
  .medium {
    width: 64%;
  }
  .breadcrumb {
    width: 160px;
  }
  .button {
    background: var(--primary, #31543b);
    border-radius: 8px;
    height: 44px;
    width: 132px;
  }
  .secondary {
    background: var(--surface, #eee8da);
    border: 1px solid var(--border, #d7d0bf);
  }
  .control {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    height: 44px;
    width: 180px;
  }
  .compact {
    width: 140px;
  }
  .search {
    width: min(100%, 360px);
  }
  .page-head-skeleton,
  .form-head {
    display: flex;
    flex-wrap: wrap;
    gap: 20px;
    justify-content: space-between;
  }
  .heading-bones {
    min-width: min(100%, 340px);
  }
  .page-head-skeleton > .button {
    margin-top: 28px;
  }
  .toolbar-bones,
  .category-bones {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-top: 32px;
  }
  .tab {
    height: 44px;
    width: 150px;
  }
  .period-bones {
    display: grid;
    gap: 8px;
    grid-template-columns: repeat(2, minmax(0, 1fr)) auto;
    margin-top: 24px;
  }
  .period-bones .control {
    width: 100%;
  }
  .period-steps {
    display: flex;
    gap: 8px;
  }
  .period-steps .button {
    width: 72px;
  }
  .register-heading {
    margin-top: 24px;
  }
  .stats-skeleton {
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    margin-top: 24px;
    max-width: 760px;
  }
  .stat-bone {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 8px;
    display: grid;
    gap: 12px;
    min-height: 82px;
    padding: 16px;
  }
  .stat-value {
    height: 24px;
    width: 48%;
  }
  .compact-stats .stat-bone {
    background: transparent;
    border: none;
    min-height: 48px;
    padding: 8px 0;
  }
  .register-skeleton {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 12px;
    margin-top: 16px;
    overflow: hidden;
  }
  .register-row {
    align-items: center;
    display: grid;
    gap: 16px;
    grid-template-columns: 36px minmax(0, 2fr) minmax(0, 1fr) minmax(0, 0.7fr);
    min-height: 68px;
    padding: 12px 20px;
  }
  .register-row + .register-row {
    border-top: 1px solid var(--border, #d7d0bf);
  }
  .register-row.no-avatar {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 0.7fr);
  }
  .feedback-sk-card {
    margin-top: 16px;
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 12px;
    background: var(--surface-raised, #fbf9f2);
    overflow: hidden;
  }
  .feedback-inbox-skeleton {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    background: var(--surface-raised, #fbf9f2);
  }
  .feedback-sk-col-subject {
    width: 44%;
  }
  .feedback-sk-col-area {
    width: 18%;
  }
  .feedback-sk-col-from {
    width: 18%;
  }
  .feedback-sk-col-updated {
    width: 88px;
  }
  .feedback-sk-col-status {
    width: 108px;
  }
  .feedback-inbox-skeleton.admin-view .feedback-sk-col-subject {
    width: 37%;
  }
  .feedback-inbox-skeleton.admin-view .feedback-sk-col-area {
    width: 17%;
  }
  .feedback-inbox-skeleton.admin-view .feedback-sk-col-role {
    width: 13%;
  }
  .feedback-inbox-skeleton.admin-view .feedback-sk-col-from {
    width: 15%;
  }
  .feedback-inbox-skeleton thead th {
    padding: 12px 14px;
    border-bottom: 1px solid #e6e0d2;
    background: #faf7ef;
    text-align: left;
  }
  .feedback-inbox-skeleton thead th.feedback-sk-status-head {
    text-align: right;
  }
  .feedback-sk-th {
    height: 11px;
    border-radius: 4px;
    opacity: 0.7;
  }
  .feedback-sk-th.short {
    width: 56px;
  }
  .feedback-sk-th.tiny {
    display: inline-block;
    width: 42px;
  }
  .feedback-inbox-skeleton tbody td {
    padding: 15px 14px;
    border-bottom: 1px solid #eee9dc;
    vertical-align: middle;
  }
  .feedback-inbox-skeleton tbody tr:last-child td {
    border-bottom: 0;
  }
  .feedback-sk-subject-cell {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .feedback-sk-index {
    width: 26px;
    height: 22px;
    flex: none;
    border-radius: 5px;
  }
  .feedback-sk-subject {
    height: 15px;
    border-radius: 5px;
  }
  .feedback-sk-tag {
    width: 86px;
    max-width: 100%;
    height: 24px;
    border-radius: 6px;
  }
  .feedback-sk-role {
    width: 64px;
    max-width: 100%;
    height: 22px;
    border-radius: 6px;
  }
  .feedback-sk-author {
    width: 78%;
    height: 14px;
    border-radius: 5px;
  }
  .feedback-sk-date {
    width: 48px;
    height: 13px;
    border-radius: 5px;
  }
  .feedback-sk-status-cell {
    text-align: right;
  }
  .feedback-sk-status {
    display: inline-block;
    width: 68px;
    height: 24px;
    border-radius: 999px;
  }
  .avatar,
  .icon,
  .check,
  .marker {
    border-radius: 50%;
  }
  .avatar {
    height: 32px;
    width: 32px;
  }
  .row-title {
    max-width: 250px;
    width: 100%;
  }
  .row-copy {
    max-width: 140px;
    width: 100%;
  }
  .form-skeleton {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 12px;
    display: grid;
    gap: 20px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 32px;
    max-width: 760px;
    padding: 24px;
  }
  .field-bones {
    display: grid;
    gap: 8px;
  }
  .full-width,
  .form-actions {
    grid-column: 1 / -1;
  }
  .label {
    height: 12px;
    width: 110px;
  }
  .textarea {
    flex: 1;
    height: 88px;
  }
  .form-actions {
    display: flex;
    gap: 12px;
    justify-content: flex-end;
  }
  .content-group,
  .workspace-group {
    margin-top: 40px;
  }
  .content-group > .section-title {
    margin-top: 12px;
  }
  .settings-group {
    display: grid;
    gap: 12px;
    max-width: 760px;
  }
  .settings-group .intro {
    margin-top: 0;
  }
  .workspace-group {
    display: grid;
    gap: 10px;
    max-width: 760px;
  }
  .workspace-item {
    align-items: center;
    display: grid;
    gap: 12px;
    grid-template-columns: 24px minmax(0, 1fr);
    min-height: 56px;
  }
  .workspace-item .row-copy {
    grid-column: 2;
  }
  .icon {
    height: 22px;
    width: 22px;
  }
  .detail-summary,
  .detail-panel {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 12px;
  }
  .detail-summary {
    align-items: center;
    display: grid;
    gap: 12px;
    grid-template-columns: 56px minmax(0, 1fr);
    margin-top: 28px;
    max-width: 760px;
    padding: 20px;
  }
  .profile {
    grid-row: span 2;
    height: 56px;
    width: 56px;
  }
  .detail-grid {
    display: grid;
    gap: 20px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-top: 20px;
    max-width: 760px;
  }
  .detail-panel {
    display: grid;
    gap: 18px;
    padding: 20px;
  }
  .thread-skeleton {
    display: grid;
    gap: 16px;
    margin-top: 28px;
    max-width: 760px;
  }
  .message {
    background: var(--surface-raised, #fbf9f2);
    border: 1px solid var(--border, #d7d0bf);
    border-radius: 12px;
    display: grid;
    gap: 10px;
    max-width: 84%;
    padding: 20px;
  }
  .outgoing {
    background: var(--surface, #eee8da);
    justify-self: end;
  }
  .reply-bones {
    border-top: 1px solid var(--border, #d7d0bf);
    display: flex;
    gap: 12px;
    padding-top: 20px;
  }
  .attendance-picker-skeleton {
    display: grid;
    gap: 12px;
    max-width: 760px;
  }
  .attendance-picker-skeleton .search {
    width: 100%;
  }
  .alphabet-bones {
    align-items: center;
    display: flex;
    gap: 10px;
    margin-top: 8px;
  }
  .marker {
    height: 20px;
    width: 20px;
  }
  .person-row {
    align-items: center;
    border-bottom: 1px solid var(--border, #d7d0bf);
    display: grid;
    gap: 12px;
    grid-template-columns: 32px minmax(0, 1fr) 24px;
    min-height: 56px;
  }
  .check {
    border: 1px solid var(--border, #d7d0bf);
    height: 22px;
    width: 22px;
  }
  @media (prefers-reduced-motion: no-preference) {
    .bone {
      background: linear-gradient(
        90deg,
        var(--surface, #eee8da),
        var(--surface-raised, #fbf9f2),
        var(--surface, #eee8da)
      );
      background-size: 200% 100%;
      animation: skeleton-shimmer 1.8s ease-in-out infinite;
    }
    .button {
      background: linear-gradient(
        90deg,
        var(--primary, #31543b),
        var(--primary-hover, #203c2a),
        var(--primary, #31543b)
      );
      background-size: 200% 100%;
    }
    @keyframes skeleton-shimmer {
      to {
        background-position: -200% 0;
      }
    }
  }
  @media (max-width: 960px) {
    .period-bones,
    .stats-skeleton.compact-stats {
      grid-template-columns: minmax(0, 1fr);
    }
    .compact-stats .stat-bone {
      align-items: center;
      grid-template-columns: 1fr 48px;
      min-height: 30px;
      padding: 0;
    }
    .compact-stats .stat-bone .short {
      width: 38%;
    }
    .compact-stats .stat-value {
      height: 16px;
      justify-self: end;
    }
    .section-skeleton,
    .route-skeleton {
      width: 100%;
    }
    .form-skeleton {
      grid-template-columns: 1fr;
      padding: 16px;
    }
    .full-width,
    .form-actions {
      grid-column: auto;
    }
    .detail-grid {
      grid-template-columns: 1fr;
    }
    .stats-skeleton {
      grid-template-columns: 1fr 1fr;
    }
    .content-group,
    .workspace-group {
      margin-top: 32px;
    }
  }
  @media (max-width: 640px) {
    .title {
      height: 30px;
      width: 88%;
    }
    .page-head-skeleton {
      display: grid;
    }
    .page-head-skeleton > .button {
      margin-top: 0;
    }
    .toolbar-bones {
      display: grid;
    }
    .control,
    .search {
      width: 100%;
    }
    .register-row {
      gap: 10px;
      grid-template-columns: 32px minmax(0, 1fr);
      padding: 12px 16px;
    }
    .register-skeleton .register-row:nth-child(n + 4) {
      display: none;
    }
    .desktop-only {
      display: none;
    }
    .form-actions .button {
      flex: 1;
    }
    .message {
      max-width: 94%;
    }
    .reply-bones {
      flex-direction: column;
    }
    .reply-bones .button {
      width: 100%;
    }
  }
  @media (max-width: 640px) and (max-height: 740px) {
    .register-skeleton .register-row:nth-child(n + 3),
    .route-skeleton .field-bones:nth-child(n + 4) {
      display: none;
    }
  }
</style>
