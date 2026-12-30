import type { Item } from './api.ts';

export function ItemCard({ item }: { item: Item }) {
  return (
    <li>
      <h2>
        {item.color.join('/')} {item.type}
      </h2>
      <p>
        {item.child}, size {item.size.join('/')}
        {item.brand && `, ${item.brand}`}
        {item.quantity !== 1 && ` (${item.quantity})`}
      </p>
      {item.location && <p>Where: {item.location}</p>}
      {item.notes && <p>{item.notes}</p>}
    </li>
  );
}
