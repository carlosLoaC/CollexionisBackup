import {
    createContext,
    useCallback,
    useContext,
    useMemo,
    useState,
    type Dispatch,
    type ReactNode,
    type SetStateAction,
} from 'react';

type SearchContextValue = {
  query: string;
  setQuery: (value: string) => void;
  suggestType: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher';
  setSuggestType: Dispatch<SetStateAction<'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher'>>;
  selectedFilters: string[];
  setSelectedFilters: Dispatch<SetStateAction<string[]>>;
  searchUiOpen: boolean;
  setSearchUiOpen: Dispatch<SetStateAction<boolean>>;
  searchFocusKey: number;
  requestSearchFocus: () => void;
  /** Active tab key when search was opened — used to prioritize results by context */
  searchContext: string;
  setSearchContext: Dispatch<SetStateAction<string>>;
};

const SearchContext = createContext<SearchContextValue | undefined>(undefined);

export function SearchProvider({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState('');
  const [suggestType, setSuggestType] = useState<'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher'>('collection');
  const [selectedFilters, setSelectedFilters] = useState<string[]>(['all']);
  const [searchUiOpen, setSearchUiOpen] = useState(false);
  const [searchFocusKey, setSearchFocusKey] = useState(0);
  const [searchContext, setSearchContext] = useState('Home');

  // useCallback ensures requestSearchFocus has a stable identity across renders,
  // preventing stale memo closures in consumers that include it in their own deps.
  const requestSearchFocus = useCallback(() => {
    setSearchFocusKey((prev) => prev + 1);
  }, []);

  const value = useMemo(
    () => ({
      query,
      setQuery,
      suggestType,
      setSuggestType,
      selectedFilters,
      setSelectedFilters,
      searchUiOpen,
      setSearchUiOpen,
      searchFocusKey,
      requestSearchFocus,
      searchContext,
      setSearchContext,
    }),
    [query, suggestType, selectedFilters, searchUiOpen, searchFocusKey, requestSearchFocus, searchContext]
  );

  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearch() {
  const context = useContext(SearchContext);
  if (!context) {
    throw new Error('useSearch must be used within SearchProvider');
  }
  return context;
}
