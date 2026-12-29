import Loading from '@/components/ui/Loading';
import SearchField from '@/components/ui/SearchField';
import QuotationList from '../../quotation/components/QuotationList';
import useUserQuotations from '../../quotation/hooks/useUserQuotations';
import useListQuery from '../../common/hooks/useListQuery';

const UserQuotations = ({ _id: userId }) => {
  const { queryString, setQueryString } = useListQuery();

  const { quotations, loading } = useUserQuotations({
    userId,
    queryString,
  });

  if (loading) return <Loading variant="list" />;
  return (
    <div className="space-y-4 mt-4">
      <SearchField defaultValue={queryString} onInputChange={setQueryString} />
      <QuotationList quotations={quotations} />
    </div>
  );
};

export default UserQuotations;
