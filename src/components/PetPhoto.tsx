import { photoUrl } from '../lib/pets';

type PetPhotoProps = {
  path?: string;
  alt: string;
  className?: string;
};

export default function PetPhoto({ path, alt, className = '' }: PetPhotoProps) {
  if (!path) {
    return (
      <div
        className={`flex items-center justify-center rounded bg-gray-100 text-xs text-gray-500 ${className}`}
      >
        Photo
      </div>
    );
  }
  return (
    <img
      src={photoUrl(path)}
      alt={alt}
      className={`rounded object-cover ${className}`}
    />
  );
}
