import React from 'react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import logoMark from '@/assets/logo-mark.svg';

// Centered card shared by the account screens reached by e-mail link
// (forgot / reset password, confirm e-mail). Same look as Login and Register.
export function AuthCard({ title, description, children }: {
    title: string;
    description?: React.ReactNode;
    children: React.ReactNode;
}) {
    return (
        <div className="flex items-center justify-center min-h-screen bg-muted/60 p-4">
            <Card className="w-full max-w-md">
                <CardHeader className="space-y-1">
                    <img src={logoMark} alt="MestreDocs" className="mx-auto mb-2 h-16 w-16 rounded-2xl" />
                    <CardTitle className="text-2xl font-bold text-center text-primary">{title}</CardTitle>
                    {description && <CardDescription className="text-center">{description}</CardDescription>}
                </CardHeader>
                {children}
            </Card>
        </div>
    );
}
