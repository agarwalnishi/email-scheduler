import { Search } from "lucide-react";

export function SearchBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-1 items-center gap-2 rounded-full bg-gray-50 px-4 py-2 text-sm text-gray-500 focus-within:ring-2 focus-within:ring-green-200">
      <Search size={16} />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search"
        className="flex-1 bg-transparent text-gray-900 outline-none placeholder:text-gray-400"
      />
    </label>
  );
}