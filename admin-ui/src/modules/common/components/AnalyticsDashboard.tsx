import React from 'react';
import { Card, CardContent, CardHeader } from '../../../components/ui/card';
import { IRoleAction } from '../../../gql/types';
import SalesSummaryReport from './SalesSummaryReport';
import useOrderAnalytics from '../hooks/useOrderAnalytics';
import useAuth from '../../Auth/useAuth';

const AnalyticsDashboard: React.FC = () => {
  const { hasRole } = useAuth();
  const canViewOrders = hasRole(IRoleAction.ViewOrders);
  const { loading, ...report } = useOrderAnalytics({
    days: 30,
    skip: !canViewOrders,
  });

  if (!canViewOrders) return null;

  if (loading) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="animate-pulse">
            <CardHeader className="pb-2">
              <div className="h-4 bg-surface-raised rounded w-1/2"></div>
              <div className="h-8 bg-surface-raised rounded w-1/3"></div>
            </CardHeader>
            <CardContent>
              <div className="h-32 bg-surface-raised rounded"></div>
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return <SalesSummaryReport {...report} />;
};

export default AnalyticsDashboard;
