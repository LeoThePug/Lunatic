import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Additional Tailwind classes */
  className?: string;
  children: React.ReactNode;
}

/** Outer container with border, shadow and rounding */
export const Card: React.FC<CardProps> = ({
  className = '',
  children,
  ...props
}) => (
  <div
    className={[
      'bg-white rounded-lg shadow-md border',
      className,
    ].join(' ')}
    {...props}
  >
    {children}
  </div>
);

/** Padding wrapper inside the card */
export const CardContent: React.FC<CardProps> = ({
  className = '',
  children,
  ...props
}) => (
  <div
    className={['p-4', className].join(' ')}
    {...props}
  >
    {children}
  </div>
);
