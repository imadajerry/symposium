import React from 'react';
import { LogOut, Shield } from 'lucide-react';
import { useAuth } from '../../context';
import { Avatar, Badge, Button, Logo } from '../ui';

interface HeaderProps {
  onAdminClick?: () => void;
}

const Header: React.FC<HeaderProps> = ({ onAdminClick }) => {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-40 bg-header text-header-ink border-b-4 border-brand-500">
      <div className="max-w-[1400px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Logo />

        <div className="flex items-center gap-2">
          {user?.role === 'admin' && onAdminClick && (
            <Button variant="ghost" size="sm" className="!text-inherit hover:!bg-white/10" icon={<Shield className="w-4 h-4" />} onClick={onAdminClick}>
              <span className="hidden md:inline">Admin</span>
            </Button>
          )}
          <div className="flex items-center gap-3 pl-3 ml-1 border-l border-current/20">
            <Avatar name={user?.name} />
            <div className="hidden sm:block leading-tight">
              <p className="text-sm font-medium">{user?.name}</p>
              <Badge tone="brand" className="capitalize mt-0.5">{user?.role}</Badge>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="!text-inherit hover:!bg-white/10" icon={<LogOut className="w-4 h-4" />} onClick={logout} aria-label="Log out">
            <span className="hidden md:inline">Log out</span>
          </Button>
        </div>
      </div>
    </header>
  );
};

export default Header;
