import { BrandedLoader } from '@/components/ui/BrandedLoader';

export default function Loading() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <BrandedLoader size="sm" />
    </div>
  );
}
