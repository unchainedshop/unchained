import Link from 'next/link';
import { useIntl } from 'react-intl';
import ImageWithFallback from '@/components/ui/ImageWithFallback';
import JSONView from '@/components/ui/JSONView';
import generateUniqueId from '../../common/utils/getUniqueId';
import { useFormatPrice } from '../../common/utils/utils';

/** The requested product with the quoted quantity, price and configuration. */
const QuotationProduct = ({ quotation }) => {
  const { formatMessage } = useIntl();
  const { formatPrice } = useFormatPrice();
  const { product, quantity, price, configuration } = quotation;

  return (
    <section className="my-6">
      <div className="rounded-lg border-t border-b border-border-default bg-surface shadow-xs sm:border">
        <div className="grid grid-cols-1 text-sm sm:grid-cols-12 sm:grid-rows-1 sm:gap-x-6 md:gap-x-8 lg:gap-x-8">
          <div className="sm:col-span-4 md:col-span-5 md:row-span-2 md:row-end-2">
            <div className="rounded-lg bg-surface-subtle md:col-span-5 md:row-span-2 md:row-end-2">
              <ImageWithFallback
                src={product?.media?.[0]?.file?.url || '/no-image.jpg'}
                layout="responsive"
                width={100}
                height={100}
                alt={formatMessage({
                  id: 'image-not-found',
                  defaultMessage: 'Image not found',
                })}
              />
            </div>
          </div>
          <div className="pt-6 pl-4 sm:col-span-7 md:row-end-1">
            <h3 className="text-lg font-medium text-text-primary">
              <Link href={`/products?slug=${generateUniqueId(product)}`}>
                {product?.texts?.title}
              </Link>
            </h3>
            <p className="mt-3 text-text-secondary">{product?.description}</p>

            {(quantity || price) && (
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-text-primary">
                {quantity ? (
                  <>
                    <dt className="text-text-secondary">
                      {formatMessage({
                        id: 'quantity',
                        defaultMessage: 'Quantity',
                      })}
                    </dt>
                    <dd>{quantity}</dd>
                  </>
                ) : null}
                {price ? (
                  <>
                    <dt className="text-text-secondary">
                      {formatMessage({ id: 'price', defaultMessage: 'Price' })}
                    </dt>
                    <dd>
                      {formatPrice(price)}{' '}
                      <span className="text-text-secondary">
                        (
                        {price.isNetPrice
                          ? formatMessage({
                              id: 'net_price',
                              defaultMessage: 'Net Price',
                            })
                          : formatMessage({
                              id: 'gross_price',
                              defaultMessage: 'Gross',
                            })}
                        )
                      </span>
                    </dd>
                  </>
                ) : null}
              </dl>
            )}

            <JSONView
              disabled
              value={JSON.stringify(
                (configuration || []).map(({ __typename, ...rest }) => rest),
                null,
                2,
              )}
              className="mt-1 block w-full rounded-md resize-none border-border-default sm:text-sm"
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default QuotationProduct;
