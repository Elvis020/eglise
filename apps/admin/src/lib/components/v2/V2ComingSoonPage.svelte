<script lang="ts">
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconCalendarCheck from '@tabler/icons-svelte-runes/icons/calendar-check';
  import IconChartBar from '@tabler/icons-svelte-runes/icons/chart-bar';
  import IconCoins from '@tabler/icons-svelte-runes/icons/coins';
  import IconFolder from '@tabler/icons-svelte-runes/icons/folder';
  import IconHeart from '@tabler/icons-svelte-runes/icons/heart';
  import IconHeartHandshake from '@tabler/icons-svelte-runes/icons/heart-handshake';
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import IconSparkles from '@tabler/icons-svelte-runes/icons/sparkles';
  import IconSpeakerphone from '@tabler/icons-svelte-runes/icons/speakerphone';
  import IconUsersGroup from '@tabler/icons-svelte-runes/icons/users-group';
  import type { V2NavIconKey } from '$lib/v2-navigation';

  let {
    eyebrow,
    title,
    description,
    highlights = [],
    icon = 'coins'
  }: {
    eyebrow: string;
    title: string;
    description: string;
    highlights?: string[];
    icon?: V2NavIconKey;
  } = $props();

  const iconMap: Record<V2NavIconKey, typeof IconCoins> = {
    'users-group': IconUsersGroup,
    'calendar-check': IconCalendarCheck,
    coins: IconCoins,
    'heart-handshake': IconHeartHandshake,
    'chart-bar': IconChartBar,
    school: IconSchool,
    heart: IconHeart,
    folder: IconFolder,
    speakerphone: IconSpeakerphone
  };

  const PrimaryIcon = $derived(iconMap[icon]);
</script>

<svelte:head><title>{title} | Eglise</title></svelte:head>

<section class="page coming-soon-page" aria-labelledby="coming-soon-title">
  <div class="coming-soon-stage">
    <div class="coming-soon-cluster" aria-hidden="true">
      <span class="cluster-orb cluster-orb-left">
        <IconSparkles size={16} stroke={1.8} />
      </span>
      <span class="cluster-orb cluster-orb-main">
        <PrimaryIcon size={28} stroke={1.7} />
      </span>
      <span class="cluster-orb cluster-orb-right">
        <span class="cluster-dot"></span>
      </span>
    </div>

    <span class="coming-soon-pill">Coming soon</span>

    <header class="coming-soon-header">
      <p class="eyebrow">{eyebrow}</p>
      <h1 id="coming-soon-title" tabindex="-1">{title}</h1>
      <p class="coming-soon-description">{description}</p>
    </header>

    {#if highlights.length}
      <ul class="coming-soon-highlights" aria-label="Planned for this section">
        {#each highlights as item}
          <li>{item}</li>
        {/each}
      </ul>
    {/if}

    <div class="coming-soon-actions">
      <a class="button primary" href="/home-v2">
        <IconArrowLeft aria-hidden="true" size={18} stroke={1.8} />
        Return to Membership
      </a>
      <a class="button secondary" href="/home-v2/feedback">
        <IconMessageCircle aria-hidden="true" size={18} stroke={1.8} />
        Share feedback
      </a>
    </div>
  </div>
</section>

<style>
  .coming-soon-page {
    display: grid;
    flex: 1 1 auto;
    min-height: 0;
    place-items: center;
    padding: 8px 0;
  }

  .coming-soon-stage {
    display: grid;
    justify-items: center;
    gap: 20px;
    width: min(520px, 100%);
    padding: 40px 32px 36px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
    text-align: center;
    animation: coming-soon-enter 280ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .coming-soon-cluster {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 148px;
    height: 76px;
  }

  .cluster-orb {
    display: grid;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--canvas);
    box-shadow: 0 8px 20px rgb(36 39 31 / 7%);
  }

  .cluster-orb-main {
    position: relative;
    z-index: 2;
    width: 64px;
    height: 64px;
    border-color: color-mix(in srgb, var(--primary) 26%, var(--border));
    color: var(--primary);
    background: var(--surface-raised);
    animation: orb-pop 380ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }

  .cluster-orb-left {
    position: absolute;
    left: 12px;
    bottom: 6px;
    z-index: 1;
    width: 36px;
    height: 36px;
    color: var(--accent-warm);
    background: var(--surface);
    animation: orb-float-left 420ms 60ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }

  .cluster-orb-right {
    position: absolute;
    top: 4px;
    right: 16px;
    z-index: 1;
    width: 32px;
    height: 32px;
    background: var(--surface);
    animation: orb-float-right 420ms 100ms cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }

  .cluster-dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--primary);
  }

  .coming-soon-pill {
    display: inline-flex;
    align-items: center;
    padding: 4px 12px;
    border: 1px solid color-mix(in srgb, var(--accent-warm) 35%, var(--border));
    border-radius: 999px;
    color: var(--accent-warm);
    background: color-mix(in srgb, var(--accent-warm) 8%, var(--surface-raised));
    font-size: 13px;
    font-weight: 600;
    line-height: 1.3;
  }

  .coming-soon-header {
    display: grid;
    gap: 8px;
    justify-items: center;
  }

  .coming-soon-header .eyebrow {
    margin: 0;
  }

  .coming-soon-header h1 {
    margin: 0;
    font: 400 32px/1.15 var(--font-display);
  }

  .coming-soon-description {
    max-width: 42ch;
    margin: 0;
    color: var(--text-secondary);
  }

  .coming-soon-highlights {
    display: grid;
    gap: 8px;
    width: 100%;
    margin: 4px 0 0;
    padding: 16px 20px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
    color: var(--text-primary);
    font-size: 14px;
    text-align: left;
    list-style: none;
  }

  .coming-soon-highlights li {
    position: relative;
    padding-left: 16px;
  }

  .coming-soon-highlights li::before {
    position: absolute;
    top: 8px;
    left: 0;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent-warm);
    content: '';
  }

  .coming-soon-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: center;
    width: 100%;
    margin-top: 4px;
  }

  @keyframes coming-soon-enter {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes orb-pop {
    from {
      opacity: 0;
      transform: scale(0.84);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @keyframes orb-float-left {
    from {
      opacity: 0;
      transform: translate(12px, -6px) scale(0.75);
    }
    to {
      opacity: 1;
      transform: translate(0, 0) scale(1);
    }
  }

  @keyframes orb-float-right {
    from {
      opacity: 0;
      transform: translate(-12px, 6px) scale(0.75);
    }
    to {
      opacity: 1;
      transform: translate(0, 0) scale(1);
    }
  }

  @media (max-width: 960px) {
    .coming-soon-page {
      min-height: auto;
      padding-top: 16px;
    }

    .coming-soon-stage {
      padding: 28px 20px 24px;
    }

    .coming-soon-header h1 {
      font-size: 28px;
    }

    .coming-soon-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .coming-soon-stage,
    .cluster-orb-main,
    .cluster-orb-left,
    .cluster-orb-right {
      animation: none;
    }
  }
</style>
