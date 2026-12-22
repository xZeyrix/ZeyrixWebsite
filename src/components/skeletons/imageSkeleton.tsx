type ImageSkeletonProps = {
  className?: string;
};

export function ImageSkeleton({ className = "" }: ImageSkeletonProps) {
  return (
    <div
      className={`
        relative overflow-hidden rounded-xl
        bg-elevated
        ${className}
      `}
    >
      <div
        className="
          absolute inset-0
          animate-shimmer
          bg-linear-to-r
          from-transparent
          via-foreground/10
          to-transparent
        "
      />
    </div>
  );
}
