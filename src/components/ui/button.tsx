import React from 'react';

export type ButtonVariant = 'default' | 'outline';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Which style to use */
  variant?: ButtonVariant;
  /** Additional Tailwind classes */
  className?: string;
  children: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  default: 'bg-blue-600 text-white hover:bg-blue-700',
  outline: 'border border-gray-300 text-gray-700 hover:bg-gray-100',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'default',
  className = '',
  children,
  ...props
}) => (
  <button
    className={[
      'inline-flex items-center justify-center px-4 py-2 rounded transition',
      variantClasses[variant],
      className,
    ].join(' ')}
    {...props}
  >
    {children}
  </button>
);
