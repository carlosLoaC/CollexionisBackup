import { BrandedLoader } from '@/components/ui/BrandedLoader';

export default function Loading() {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background/95 backdrop-blur-sm">
      <BrandedLoader size="lg" />
    </div>
  );
}
