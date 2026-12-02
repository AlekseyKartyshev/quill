export function Logo({ size = 24 }: { size?: number }) {
  return <img className="quill-logo" src={`${import.meta.env.BASE_URL}quill.svg`} width={size} height={size} alt="" aria-hidden="true" draggable={false} />;
}
