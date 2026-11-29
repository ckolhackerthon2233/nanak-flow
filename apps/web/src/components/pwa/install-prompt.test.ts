import { afterEach, describe, expect, it, vi } from 'vitest';
import { listenForInstallPrompt, promptInstall } from './install-prompt';

function installEvent(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  return Object.assign(event, {
    prompt: vi.fn().mockResolvedValue(undefined),
    userChoice: Promise.resolve({ outcome }),
  });
}

describe('install prompt', () => {
  let stop: () => void = () => undefined;
  afterEach(() => stop());

  it('does nothing until the browser offers to install', async () => {
    expect(await promptInstall()).toBe(false);
  });

  it('holds back the browser banner and shows the dialog once on request', async () => {
    const target = new EventTarget() as unknown as Window;
    stop = listenForInstallPrompt(target);
    const event = installEvent('accepted');
    target.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(await promptInstall()).toBe(true);
    expect(event.prompt).toHaveBeenCalledOnce();
    // The offer is single-use.
    expect(await promptInstall()).toBe(false);
  });

  it('forgets the offer once the app is installed', async () => {
    const target = new EventTarget() as unknown as Window;
    stop = listenForInstallPrompt(target);
    target.dispatchEvent(installEvent('accepted'));
    target.dispatchEvent(new Event('appinstalled'));
    expect(await promptInstall()).toBe(false);
  });
});
