import { useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import Combobox from '@/components/ui/form/Combobox';
import { IProductType, ISortDirection } from '../../../gql/types';
import deBounce from '../../common/utils/deBounce';
import useProducts from '../../product/hooks/useProducts';

const EnrollmentPlanSelect = ({
  onSelect,
}: {
  onSelect: (plan: { value: string; label: string }) => void;
}) => {
  const { formatMessage } = useIntl();
  const [queryString, setQueryString] = useState('');
  const onSearch = useMemo(() => deBounce(200)(setQueryString), []);

  const { products, loading } = useProducts({
    queryString,
    limit: 20,
    includeDrafts: false,
    sort: [{ key: 'created', value: ISortDirection.Desc }],
    type: IProductType.PlanProduct,
  });

  const options = useMemo(
    () =>
      (products || []).map((product: any) => ({
        value: product._id,
        label: product.texts?.title || product._id,
      })),
    [products],
  );

  return (
    <Combobox
      name="planProductId"
      placeholder={formatMessage({
        id: 'search_plan_product',
        defaultMessage: 'Search plan product...',
      })}
      isLoading={loading}
      onChange={(value) => {
        const plan = options.find((option) => option.value === value);
        if (plan) onSelect(plan);
      }}
      onSearch={onSearch}
      options={options}
      className="w-full text-sm"
    />
  );
};

export default EnrollmentPlanSelect;
