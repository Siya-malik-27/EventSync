const providerLabels: Record<string, string> = {
  mock: 'EventSync test gateway',
  razorpay: 'Razorpay',
};

export function formatPaymentProvider(provider: string): string {
  return providerLabels[provider] ?? provider;
}

export function formatPaymentMethod(method: string | null): string {
  return method ?? 'Method not recorded';
}
