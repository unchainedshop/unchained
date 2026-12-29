import SearchField from '@/components/ui/SearchField';
import EnrollmentList from '../../enrollment/components/EnrollmentList';
import useUserEnrollments from '../../enrollment/hooks/useUserEnrollments';
import useListQuery from '../../common/hooks/useListQuery';

const UserEnrollments = ({ _id: userId }) => {
  const { queryString, setQueryString } = useListQuery();

  const { enrollments } = useUserEnrollments({
    userId,
    queryString,
  });

  return (
    <div className="space-y-4 mt-4">
      <SearchField defaultValue={queryString} onInputChange={setQueryString} />
      <EnrollmentList enrollments={enrollments} />
    </div>
  );
};

export default UserEnrollments;
