import type { Messages } from '@/shared/i18n/types';

type SetupScreenProps = Readonly<{
  messages: Messages['setup'];
}>;

export function SetupScreen({ messages }: SetupScreenProps) {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-2xl flex-col justify-center gap-6 px-5 py-10 sm:px-8">
      <p className="font-semibold">{messages.brand}</p>

      <h1 className="text-3xl leading-relaxed font-bold sm:text-4xl">{messages.heading}</h1>

      <p>{messages.description}</p>

      <section aria-label={messages.status} className="rounded-lg border-2 border-current p-5">
        <h2 className="mb-3 text-xl font-semibold">{messages.status}</h2>
        <p>{messages.notice}</p>
      </section>

      <p className="text-base">{messages.privacy}</p>
    </main>
  );
}
