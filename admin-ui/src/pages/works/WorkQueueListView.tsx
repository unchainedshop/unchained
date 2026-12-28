import { useIntl } from 'react-intl';
import { useRouter } from 'next/router';
import { useMemo, useCallback, useState } from 'react';

import InfiniteScroll from '../../modules/common/components/InfiniteScroll';
import Loading from '@/components/ui/Loading';
import WorkFilter from '../../modules/work/components/WorkFilter';
import WorkList from '../../modules/work/components/WorkList';
import MessagesList from '../../modules/work/components/MessagesList';
import Tab from '@/components/ui/Tab';
import SearchWithTags from '../../modules/common/components/SearchWithTags';
import useWorkQueue from '../../modules/work/hooks/useWorkQueue';
import { DefaultLimit } from '../../modules/common/data/miscellaneous';
import {
  convertSortFieldsToQueryFormat,
  normalizeQuery,
} from '../../modules/common/utils/utils';
import { ISortOptionInput, IWorkStatus, IWorkType } from '../../gql/types';
import groupMessageWorks from '../../modules/work/utils/groupMessageWorks';
import { EnvelopeIcon, RectangleStackIcon } from '@heroicons/react/24/outline';
import useActiveWorkTypes from '../../modules/work/hooks/useActiveWorkTypes';
import ListHeader from '@/components/ui/ListHeader';
import Toggle from '@/components/ui/Toggle';
const SYSTEM_MESSAGE_TYPES = ['MESSAGE', 'EMAIL', 'SMS', 'PUSH'];
const isMessageType = (type: string) => SYSTEM_MESSAGE_TYPES.includes(type);
const WorkQueueListView = () => {
  const { query, push } = useRouter();
  const { formatMessage } = useIntl();
  const [expandedMessages, setExpandedMessages] = useState<Set<string>>(
    new Set(),
  );
  const { activeWorkTypes } = useActiveWorkTypes();
  const queryTypes = ((query.types as string) ?? '').split(',').filter(Boolean);
  const isMessagesTab = query?.tab === 'messages';
  const hideMessages = query?.hideMessages === 'true';
  const isListedType = (type: string) => !hideMessages || !isMessageType(type);
  const availableTypeFilters = activeWorkTypes.filter(isListedType);

  let currentTypes: string[];
  if (isMessagesTab) currentTypes = activeWorkTypes.filter(isMessageType);
  else if (queryTypes.length) currentTypes = queryTypes.filter(isListedType);
  else if (hideMessages) currentTypes = availableTypeFilters;

  const filter = {
    created: {
      start: query?.start as string,
      end: query?.end as string,
    },
    status: (query?.status as string)?.split(',') as IWorkStatus[],
    types: currentTypes as IWorkType[],
  };
  const limit = parseInt(query?.limit as string, 10) || DefaultLimit;
  const offset = parseInt(query?.skip as string, 10) || 0;

  const sort = query?.sort || '';
  const { queryString, workerId, ...restQuery } = query;
  const sortKeys = convertSortFieldsToQueryFormat(sort);

  const { workQueue, loadMore, loading, hasMore } = useWorkQueue({
    queryString: queryString as string,
    limit,
    ...filter,
    sort: sortKeys as ISortOptionInput[],
    offset,
  });

  const { messageGroups } = useMemo(
    () => ({
      messageGroups: groupMessageWorks(workQueue),
    }),
    [workQueue],
  );

  const tabItems = useMemo(
    () => [
      {
        id: 'all',
        title: formatMessage({
          id: 'all_workers',
          defaultMessage: 'All Workers',
        }),
        Icon: <RectangleStackIcon className="h-5 w-5" />,
      },
      {
        id: 'messages',
        title: formatMessage({ id: 'messages', defaultMessage: 'Messages' }),
        Icon: <EnvelopeIcon className="h-5 w-5" />,
      },
    ],
    [formatMessage],
  );

  const setQueryStringCallback = useCallback(
    (searchString) => {
      const { skip, ...withoutSkip } = restQuery;
      if (searchString) {
        push({
          query: normalizeQuery(withoutSkip, searchString, 'queryString'),
        });
      } else {
        push({
          query: normalizeQuery(restQuery),
        });
      }
    },
    [restQuery, push],
  );

  const toggleExpanded = useCallback((messageId: string) => {
    setExpandedMessages((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(messageId)) {
        newSet.delete(messageId);
      } else {
        newSet.add(messageId);
      }
      return newSet;
    });
  }, []);

  const WorkQueueContent = useCallback(
    ({ selectedView = 'all' }) => {
      const isMessagesView = selectedView === 'messages';
      const messagesHasMore = isMessagesView
        ? hasMore && messageGroups.length > 0
        : hasMore;
      const threshold = isMessagesView ? 600 : 200; // Use larger threshold for messages to prevent infinite loops

      return (
        <InfiniteScroll
          loading={loading}
          hasMore={messagesHasMore}
          onLoadMore={loadMore}
          threshold={threshold}
        >
          {loading && workQueue?.length === 0 ? (
            <Loading variant="list" />
          ) : isMessagesView ? (
            <MessagesList
              messageGroups={messageGroups}
              sortable
              expandedMessages={expandedMessages}
              onToggleExpanded={toggleExpanded}
            />
          ) : (
            <WorkList workQueue={workQueue} sortable />
          )}
        </InfiniteScroll>
      );
    },
    [
      loading,
      hasMore,
      loadMore,
      workQueue,
      messageGroups,
      expandedMessages,
      toggleExpanded,
    ],
  );

  return (
    <>
      <WorkFilter workTypes={isMessagesTab ? [] : availableTypeFilters} />
      {!isMessagesTab && (
        <ListHeader>
          <Toggle
            toggleKey="hideMessages"
            toggleText={formatMessage({
              id: 'hide_messages',
              defaultMessage: 'Hide messages',
            })}
          />
        </ListHeader>
      )}
      <SearchWithTags
        onSearchChange={setQueryStringCallback}
        defaultSearchValue={queryString}
      >
        <Tab tabItems={tabItems} defaultTab="all">
          <WorkQueueContent />
        </Tab>
      </SearchWithTags>
    </>
  );
};

export default WorkQueueListView;
