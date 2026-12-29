import buildAssortmentTree from '../utils/buildAssortmentTree';
import TangleTree from './TangleTree';

const AssortmentGraph = ({ assortments }) => {
  return (
    <div className="relative w-full h-max rounded-lg bg-surface-input dark:shadow-none text-text-primary">
      <TangleTree data={buildAssortmentTree(assortments)} />
    </div>
  );
};

export default AssortmentGraph;
