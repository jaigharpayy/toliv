import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { contactLink, type SearchValues, type Stay } from './inventory';

export function RequestAction({ stay, search, error = '', onInvalid, className = '', purpose = '', funding = '', allowance }: {
 stay?: Stay; search?: SearchValues; error?: string; onInvalid?: () => void; className?: string;
 purpose?: string; funding?: string; allowance?: number;
}) {
 return <Button asChild className={className}><a href={contactLink(stay, search, purpose, funding, allowance)} target="_blank" rel="noopener noreferrer" onClick={event => {
  if (error) { event.preventDefault(); onInvalid?.(); }
 }}>Request this stay <ArrowRight /></a></Button>;
}