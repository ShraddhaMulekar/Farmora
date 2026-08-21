export type OnboardingSlideData = {
  id: string;
  emoji: string;
  title: string;
  description: string;
};

export const onboardingSlides: OnboardingSlideData[] = [
  {
    id: '1',
    emoji: '🚀',
    title: 'Welcome to 85 East',
    description: 'Everything you need, organized in one simple place.',
  },
  {
    id: '2',
    emoji: '🔒',
    title: 'Secure by design',
    description: 'Your account is protected with secure, modern sign-in.',
  },
  {
    id: '3',
    emoji: '✅',
    title: "Let's get started",
    description: 'Create your account and you’ll be ready to go in seconds.',
  },
];
