# Приложение G. Библиография и дальнейшее чтение

Библиография разделена по темам. Ссылки ниже указывают на первичные работы или стандартные издания; конкретные выводы из них не заменяют проверку реализации и границ применения.

## Спреды и коинтеграция

- Engle, R. F.; Granger, C. W. J. (1987). “Co-integration and Error Correction: Representation, Estimation, and Testing.” *Econometrica*, 55(2), 251–276. DOI: 10.2307/1913236. Основы коинтеграции и представления коррекции ошибок.
- MacKinnon, J. G. (2010). “Critical Values for Cointegration Tests.” *Queen’s Economics Department Working Paper* 1227. Критические значения зависят от конкретной процедуры и размера выборки.
- Johansen, S. (1995). *Likelihood-Based Inference in Cointegrated Vector Autoregressive Models*. Oxford University Press. Ранг коинтеграции в многомерной системе.
- Hamilton, J. D. (1994). *Time Series Analysis*. Princeton University Press. Стационарность, авторегрессии и временные ряды.

## Торговля парами и микроструктура

- Gatev, E.; Goetzmann, W. N.; Rouwenhorst, K. G. (2006). “Pairs Trading: Performance of a Relative-Value Arbitrage Rule.” *Review of Financial Studies*, 19(3), 797–827. Исторический пример исследования пар; результаты относятся к описанному периоду и протоколу.
- Murray, C. J. (1994). “A Drunk and Her Dog: An Illustration of Cointegration and Error Correction.” *The American Statistician*, 48(1), 37–39. Наглядная иллюстрация коинтеграции.
- Cont, R.; Kukanov, A.; Stoikov, S. (2014). “The Price Impact of Order Book Events.” *Journal of Financial Econometrics*, 12(1), 47–88. Событийный order-flow imbalance и ценовое воздействие.
- Easley, D.; López de Prado, M.; O’Hara, M. (2012). “Flow Toxicity and Liquidity in a High-Frequency World.” *Review of Financial Studies*, 25(5), 1457–1493. VPIN и дискуссия о токсичности потока; не трактовать индикатор как универсальный сигнал.
- Hasbrouck, J. (2007). *Empirical Market Microstructure*. Oxford University Press. Исполнение, ликвидность и ценовое воздействие.

## Оценка стратегий и риск переобучения

- Bailey, D. H.; Borwein, J. M.; López de Prado, M.; Zhu, Q. J. (2014). “The Probability of Backtest Overfitting.” *Journal of Computational Finance*, 20(4), 39–69. CSCV/PBO; метод не делает перекрывающиеся разбиения независимыми.
- Bailey, D. H.; López de Prado, M. (2014). “The Deflated Sharpe Ratio: Correcting for Selection Bias, Backtest Overfitting and Non-Normality.” *Journal of Portfolio Management*, 40(5), 94–107. Коррекция Sharpe с учётом выбора и распределения.
- López de Prado, M. (2018). *Advances in Financial Machine Learning*. Wiley. Валидация временных рядов, метки и оценка стратегий; применять только после точного определения событий и утечек.
- White, H. (2000). “A Reality Check for Data Snooping.” *Econometrica*, 68(5), 1097–1126. Множественный выбор моделей и data snooping.
- Politis, D. N.; Romano, J. P. (1994). “The Stationary Bootstrap.” *Journal of the American Statistical Association*, 89(428), 1303–1313. Блочный ресэмплинг с сохранением части временной зависимости.

## Вероятность, выживаемость и управление портфелем

- Kaplan, E. L.; Meier, P. (1958). “Nonparametric Estimation from Incomplete Observations.” *Journal of the American Statistical Association*, 53(282), 457–481. Оценка дожития с цензурированными наблюдениями.
- Andersen, P. K.; Borgan, Ø.; Gill, R. D.; Keiding, N. (1993). *Statistical Models Based on Counting Processes*. Springer. События, цензурирование и конкурирующие риски.
- Kelly, J. L. (1956). “A New Interpretation of Information Rate.” *Bell System Technical Journal*, 35(4), 917–926. Оптимизация долгосрочного логарифмического роста при сильных предпосылках.
- Nemhauser, G. L.; Wolsey, L. A.; Fisher, M. L. (1978). “An analysis of approximations for maximizing submodular set functions—I.” *Mathematical Programming*, 14, 265–294. Гарантия жадного алгоритма для конкретного класса задач, не автоматически для Sharpe/CVaR портфеля.

**Как цитировать в учебнике:** связывать конкретное утверждение с конкретной работой; указывать, что именно воспроизведено, какие данные и период использованы, а также отличия учебной реализации от метода первоисточника. DOI и библиографические сведения перед публикацией сверить по каталогу издателя.
