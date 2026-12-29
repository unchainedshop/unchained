import SearchField from '@/components/ui/SearchField';
import OrderList from '../../order/components/OrderList';

import useUserOrders from '../../order/hooks/useUserOrders';

import Toggle from '@/components/ui/Toggle';
import { useIntl } from 'react-intl';
import useListQuery from '../../common/hooks/useListQuery';

const UserOrders = ({ _id: userId }) => {
  const { formatMessage } = useIntl();
  const { query, queryString, setQueryString, sortKeys } = useListQuery();
  const includeCarts = query?.includeCarts === 'true';

  const { orders, loading } = useUserOrders({
    userId,
    queryString,
    sort: sortKeys,
    includeCarts,
  });

  return (
    <div className="space-y-4 mt-4">
      <Toggle
        toggleText={formatMessage({
          id: 'show_carts',
          defaultMessage: 'Show carts',
        })}
        toggleKey="includeCarts"
        active={includeCarts}
      />
      <SearchField defaultValue={queryString} onInputChange={setQueryString} />
      <OrderList loading={loading} orders={orders} showUser={false} sortable />
    </div>
  );
};

export default UserOrders;
