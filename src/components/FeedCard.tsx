import { Link } from 'react-router-dom';
import { formatDistance, formatLastSeen } from '../lib/format';
import type { FeedItem } from '../lib/feed';

export default function FeedCard({ item }: { item: FeedItem }) {
  return (
    <Link
      to={`/reports/${item.reportId}`}
      className="flex gap-3 rounded border border-gray-200 p-2 md:flex-col"
    >
      {item.photoUrl ? (
        <img
          src={item.photoUrl}
          alt={item.petName}
          className="h-16 w-16 shrink-0 rounded object-cover md:h-32 md:w-full"
        />
      ) : (
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-gray-100 text-xs text-gray-500 md:h-32 md:w-full">
          Photo
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{item.petName}</p>
        <p className="truncate text-sm text-gray-600">
          {[item.species, item.breed].filter(Boolean).join(' · ')}
        </p>
        <p className="text-sm text-gray-600">
          Last seen {formatLastSeen(item.lastSeenAt)}
        </p>
        <p className="text-xs text-gray-500">
          {formatDistance(item.distanceMiles)}
        </p>
      </div>
    </Link>
  );
}
