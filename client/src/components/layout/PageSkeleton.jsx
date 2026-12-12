import { Skeleton, SkeletonText } from '../ui';

export function PageSkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-10 flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-9 w-64" />
      </div>
      <Skeleton className="h-44 w-full rounded-xl" />
      <SkeletonText lines={3} />
    </div>
  );
}
