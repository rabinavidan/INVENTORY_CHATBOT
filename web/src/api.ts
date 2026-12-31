export interface Item {
  id: string;
  child: string;
  type: string;
  size: string[];
  color: string[];
  brand: string;
  location: string;
  quantity: number;
  notes: string;
}

export interface SearchResult {
  total: number;
  items: Item[];
}

export async function search(question: string): Promise<SearchResult> {
  const response = await fetch('/api/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ question }),
  });
  if (!response.ok) throw new Error(`Search failed with status ${response.status}`);
  return response.json();
}
