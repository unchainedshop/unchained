import { gql } from '@apollo/client';

const WorkFragment = gql`
  fragment WorkFragment on Work {
    _id
    type
    scheduled
    status
    started
    success
    finished
    created
    deleted
    retries
    original {
      _id
    }
    retryOf {
      _id
    }
    input
    result
  }
`;

export default WorkFragment;
