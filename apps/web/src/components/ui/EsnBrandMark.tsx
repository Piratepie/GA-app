export function EsnBrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="14" fill="#2e3192" />
      <circle cx="32" cy="32" r="18" stroke="#00aeef" strokeWidth="5" />
      <path
        d="M32 18L35.8 27.2L45.5 28L38 34.4L40.3 44L32 38.8L23.7 44L26 34.4L18.5 28L28.2 27.2L32 18Z"
        fill="#ffffff"
      />
    </svg>
  );
}
