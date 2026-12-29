import Link from 'next/link';
import { useRouter } from 'next/router';
import { useIntl } from 'react-intl';

const BreadCrumbs = ({
  routeName = null,
  currentPageTitle = null,
  depth = null,
}) => {
  const router = useRouter();
  const { formatMessage } = useIntl();

  // Mapping of route segments to translation keys
  const routeTranslations = {
    home: 'home',
    products: 'products',
    orders: 'orders',
    users: 'users',
    assortments: 'assortments',
    filters: 'filters',
    tokens: 'tokens',
    quotations: 'quotations',
    enrollments: 'enrollments',
    activities: 'activities',
    works: 'work_queue',
    management: 'manage',
    exports: 'recent_exports',
    events: 'events',
    currency: 'currencies',
    country: 'countries',
    language: 'languages',
    'delivery-provider': 'delivery_providers',
    'payment-provider': 'payment_providers',
    'warehousing-provider': 'warehousing_provider',
    system: 'system',
    account: 'account',
    new: 'new',
    edit: 'edit',
  };
  const pathArr = router.asPath
    ?.split('/')
    ?.filter((name, i) => router.asPath?.split('/')?.indexOf(name) === i);
  if (!routeName && !currentPageTitle && pathArr.at(-1)?.startsWith('?'))
    pathArr.pop();
  if (pathArr.length === 1) return null;

  let currentRoute = '';
  // location of the page, used when supporting  non-url safe urls that may have / in them to tell it where the page is located on the page hierarchy
  if (depth) pathArr.splice(depth);
  // if current page name is provided use it as the last item of breadcrumb
  if (routeName) pathArr[pathArr.length - 1] = routeName;

  const result = pathArr?.map((e, i) => {
    currentRoute += `${e}/`;
    if (!e) {
      return {
        name: formatMessage({ id: 'home', defaultMessage: 'Home' }),
        path: '/',
      };
    }
    // if routeName is given dont modify the string else
    // remove hyphens incase it hyphen deliminated slug
    const pathSegment = e?.split('?')[0];
    const pathName = routeName ? pathSegment : pathSegment.replace(/-/g, ' ');

    // Try to get translation for this route segment
    const translationKey = routeTranslations[pathSegment];
    const translatedName = translationKey
      ? formatMessage({ id: translationKey, defaultMessage: pathName })
      : decodeURIComponent(pathName);

    return {
      name: translatedName,
      path:
        i === pathArr.length - 1
          ? router.asPath
          : currentRoute.replace(/.$/, ''),
    };
  });
  const parent = result?.length > 1 ? result[result.length - 2] : null;

  return (
    <>
      {parent && (
        <nav
          className="mb-4 flex sm:hidden"
          aria-label={formatMessage({
            id: 'breadcrumb',
            defaultMessage: 'Breadcrumb',
          })}
        >
          <Link
            href={parent.path}
            className="flex items-center text-sm font-medium capitalize text-text-muted hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring rounded-md px-1 py-1"
          >
            <svg
              className="mr-1.5 h-4 w-4 shrink-0"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M12.707 5.293a1 1 0 010 1.414L9.414 10l3.293 3.293a1 1 0 01-1.414 1.414l-4-4a1 1 0 010-1.414l4-4a1 1 0 011.414 0z"
                clipRule="evenodd"
              />
            </svg>
            {parent.name}
          </Link>
        </nav>
      )}
      <nav
        className="mb-5 hidden sm:flex lg:mt-5 lg:mb-8"
        aria-label={formatMessage({
          id: 'breadcrumb',
          defaultMessage: 'Breadcrumb',
        })}
      >
        <ol className="flex items-center space-x-4">
          {result?.map((data, i) => (
            <li key={data.path}>
              <div className="flex items-center">
                {i !== 0 && (
                  <svg
                    className="mr-4 h-5 w-5 shrink-0 text-text-muted"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
                <Link
                  href={data.path}
                  className="text-sm font-medium capitalize text-text-muted hover:text-text-primary focus:outline-hidden focus:ring-2 focus:ring-focus-ring rounded-md px-1 py-1"
                >
                  {i === result.length - 1 && currentPageTitle
                    ? currentPageTitle
                    : data.name}
                </Link>
              </div>
            </li>
          ))}
        </ol>
      </nav>
    </>
  );
};

export default BreadCrumbs;
